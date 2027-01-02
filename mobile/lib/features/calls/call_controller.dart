import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:livekit_client/livekit_client.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/auth/auth_models.dart';
import 'call_models.dart';

/// Checks whether LiveKit is configured on the backend (`/api/calls/status`).
final callsEnabledProvider = FutureProvider<bool>((ref) async {
  final role = ref.watch(authControllerProvider).session?.role;
  if (role != UserRole.farmer && role != UserRole.officer) return false;
  try {
    final res = await ref.read(apiClientProvider).dio.get<dynamic>('/calls/status');
    return res.data is Map && res.data['enabled'] == true;
  } catch (_) {
    return false;
  }
});

/// One audio-only LiveKit voice call at a time, kept above routes so
/// navigating between screens never drops an active call.
class CallController extends StateNotifier<CallState> {
  final Ref _ref;
  Room? _room;
  EventsListener<RoomEvent>? _listener;
  Timer? _timer;
  bool _busy = false;
  bool _sdkInitialized = false;

  CallController(this._ref) : super(const CallState()) {
    // Automatically disconnect LiveKit & release wakelock on sign-out.
    _ref.listen<AuthState>(authControllerProvider, (prev, next) {
      if (prev?.session != null && next.session == null) {
        hangUp();
      }
    });
  }

  Future<void> startCall({
    required String bookingId,
    required String label,
  }) async {
    if (_busy || state.isActive) return;
    _busy = true;

    // Request microphone permission strictly when user taps Call / Join Call.
    final mic = await Permission.microphone.request();
    if (!mic.isGranted) {
      _busy = false;
      state = CallState(
        phase: CallPhase.error,
        bookingId: bookingId,
        label: label,
        errorMessage: mic.isPermanentlyDenied
            ? 'Microphone permission permanently denied. Enable it in Android Settings to make voice calls.'
            : 'Allow microphone permission to start a voice call.',
      );
      return;
    }

    // Best-effort headset routing permission on Android 12+ (never blocks call).
    try {
      await Permission.bluetoothConnect.request();
    } catch (_) {}

    state = CallState(
      phase: CallPhase.connecting,
      bookingId: bookingId,
      label: label,
    );

    try {
      final res = await _ref
          .read(apiClientProvider)
          .dio
          .post<dynamic>('/calls/$bookingId/join');
      final data = res.data;
      if (data is! Map || data['url'] == null || data['token'] == null) {
        throw Exception('Invalid call session response');
      }

      final url = data['url'].toString();
      final token = data['token'].toString();

      if (!_sdkInitialized) {
        await LiveKitClient.initialize();
        _sdkInitialized = true;
      }

      final room = Room(
        roomOptions: const RoomOptions(
          adaptiveStream: false,
          dynacast: false,
        ),
      );
      _room = room;
      final listener = room.createListener();
      _listener = listener;

      listener
        ..on<ParticipantConnectedEvent>((_) => _syncParticipantState())
        ..on<ParticipantDisconnectedEvent>((_) => hangUp())
        ..on<RoomReconnectingEvent>((_) {
          if (mounted) state = state.copyWith(phase: CallPhase.reconnecting);
        })
        ..on<RoomReconnectedEvent>((_) => _syncParticipantState())
        ..on<RoomDisconnectedEvent>((_) {
          if (_room == room) {
            _cleanupRoom();
            if (mounted && state.isActive) {
              state = state.copyWith(phase: CallPhase.ended);
            }
          }
        });

      await room.connect(url, token);
      await room.localParticipant?.setMicrophoneEnabled(true);
      await AudioManager.instance.setSpeakerOutputPreferred(false);
      await WakelockPlus.enable().catchError((_) {});

      if (_room != room) {
        await room.disconnect();
        return;
      }

      _syncParticipantState();
      _startTimer();
    } catch (e) {
      await _cleanupRoom();
      if (mounted) {
        state = CallState(
          phase: CallPhase.error,
          bookingId: bookingId,
          label: label,
          errorMessage: ApiClient.messageFrom(
            e,
            fallback: 'Could not connect voice call. Please try again.',
          ),
        );
      }
    } finally {
      _busy = false;
    }
  }

  void _syncParticipantState() {
    final room = _room;
    if (room == null || !mounted) return;
    final hasRemote = room.remoteParticipants.isNotEmpty;
    state = state.copyWith(
      phase: hasRemote ? CallPhase.connected : CallPhase.ringing,
    );
  }

  void _startTimer() {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted || !state.isActive) return;
      if (state.phase == CallPhase.connected) {
        state = state.copyWith(elapsedSeconds: state.elapsedSeconds + 1);
      }
    });
  }

  Future<void> toggleMute() async {
    final room = _room;
    if (room == null) return;
    final nextMuted = !state.muted;
    try {
      await room.localParticipant?.setMicrophoneEnabled(!nextMuted);
      if (mounted) state = state.copyWith(muted: nextMuted);
    } catch (_) {}
  }

  Future<void> toggleSpeaker() async {
    final next = !state.speakerOn;
    try {
      await AudioManager.instance.setSpeakerOutputPreferred(next);
      if (mounted) state = state.copyWith(speakerOn: next);
    } catch (_) {}
  }

  Future<void> hangUp() async {
    final bookingId = state.bookingId;
    await _cleanupRoom();
    if (bookingId != null && bookingId.isNotEmpty) {
      _ref
          .read(apiClientProvider)
          .dio
          .post<dynamic>('/calls/$bookingId/end')
          .catchError((_) => throw Exception('ignored'));
    }
    if (mounted) {
      state = const CallState();
    }
  }

  void dismiss() {
    if (!state.isActive) {
      state = const CallState();
    }
  }

  Future<void> _cleanupRoom() async {
    _timer?.cancel();
    _timer = null;
    final listener = _listener;
    _listener = null;
    await listener?.dispose();
    final room = _room;
    _room = null;
    try {
      await room?.disconnect();
    } catch (_) {}
    try {
      await room?.dispose();
    } catch (_) {}
    await WakelockPlus.disable().catchError((_) {});
  }

  @override
  void dispose() {
    _cleanupRoom();
    super.dispose();
  }
}

final callControllerProvider =
    StateNotifierProvider<CallController, CallState>((ref) {
  return CallController(ref);
});
