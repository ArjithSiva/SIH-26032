import 'dart:async';
import 'dart:convert';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import 'notification_router.dart';

/// Top-level background FCM handler required by Android release AOT builds.
@pragma('vm:entry-point')
Future<void> harvqFirebaseBackgroundHandler(RemoteMessage message) async {
  try {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp();
    }
  } catch (_) {}
}

enum PushAvailability {
  unknown,
  unavailable, // google-services.json not present in this build
  needsPermission,
  denied,
  permanentlyDenied,
  enabled,
}

class PushState {
  final PushAvailability availability;
  final String? token;
  final bool bannerDismissed;
  final String? pendingRoute;

  const PushState({
    this.availability = PushAvailability.unknown,
    this.token,
    this.bannerDismissed = false,
    this.pendingRoute,
  });

  PushState copyWith({
    PushAvailability? availability,
    String? token,
    bool clearToken = false,
    bool? bannerDismissed,
    String? pendingRoute,
    bool clearPendingRoute = false,
  }) {
    return PushState(
      availability: availability ?? this.availability,
      token: clearToken ? null : (token ?? this.token),
      bannerDismissed: bannerDismissed ?? this.bannerDismissed,
      pendingRoute:
          clearPendingRoute ? null : (pendingRoute ?? this.pendingRoute),
    );
  }
}

/// Manages Firebase Cloud Messaging safely:
/// - Never crashes when `google-services.json` is absent (sets `unavailable`).
/// - Never requests `POST_NOTIFICATIONS` on cold launch (opt-in only).
/// - Registers device token on sign-in / refresh, unregisters on sign-out.
class PushController extends StateNotifier<PushState> {
  static const _dismissedKey = 'harvq_push_banner_dismissed';

  final Ref _ref;
  final FlutterLocalNotificationsPlugin _local =
      FlutterLocalNotificationsPlugin();
  StreamSubscription<String>? _refreshSub;
  StreamSubscription<RemoteMessage>? _fgSub;
  StreamSubscription<RemoteMessage>? _tapSub;
  bool _initialized = false;

  PushController(this._ref) : super(const PushState()) {
    _ref.listen<AuthState>(authControllerProvider, (prev, next) {
      if (prev?.session != null && next.session == null) {
        unregisterCurrentToken();
      } else if (prev?.session == null && next.session != null) {
        if (state.availability == PushAvailability.enabled &&
            state.token != null) {
          _registerWithBackend(state.token!);
        }
      }
    });
    _init();
  }

  Future<void> _init() async {
    final prefs = await SharedPreferences.getInstance();
    final dismissed = prefs.getBool(_dismissedKey) ?? false;

    try {
      if (Firebase.apps.isEmpty) {
        await Firebase.initializeApp();
      }
    } catch (_) {
      // Expected in builds without google-services.json.
      if (mounted) {
        state = PushState(
          availability: PushAvailability.unavailable,
          bannerDismissed: dismissed,
        );
      }
      return;
    }

    await _initLocalChannels();
    FirebaseMessaging.onBackgroundMessage(harvqFirebaseBackgroundHandler);

    final messaging = FirebaseMessaging.instance;
    final perm = await Permission.notification.status;

    PushAvailability avail;
    String? fcmToken;
    if (perm.isGranted) {
      avail = PushAvailability.enabled;
      fcmToken = await messaging.getToken().catchError((_) => null);
      if (fcmToken != null &&
          _ref.read(authControllerProvider).isAuthenticated) {
        await _registerWithBackend(fcmToken);
      }
    } else if (perm.isPermanentlyDenied) {
      avail = PushAvailability.permanentlyDenied;
    } else if (perm.isDenied) {
      avail = PushAvailability.needsPermission;
    } else {
      avail = PushAvailability.needsPermission;
    }

    // Listen for foreground messages -> heads-up local notification.
    _fgSub = FirebaseMessaging.onMessage.listen(_showForegroundNotification);
    // Background notification tap.
    _tapSub = FirebaseMessaging.onMessageOpenedApp.listen((m) {
      _handlePayloadTap(m.data);
    });
    // Token rotation.
    _refreshSub = messaging.onTokenRefresh.listen((newToken) {
      if (!mounted) return;
      state = state.copyWith(token: newToken);
      if (_ref.read(authControllerProvider).isAuthenticated) {
        _registerWithBackend(newToken);
      }
    });

    // Terminated-launch tap.
    final initial = await messaging.getInitialMessage().catchError((_) => null);
    if (initial != null) {
      _handlePayloadTap(initial.data);
    }

    _initialized = true;
    if (mounted) {
      state = PushState(
        availability: avail,
        token: fcmToken,
        bannerDismissed: dismissed,
      );
    }
  }

  Future<void> _initLocalChannels() async {
    const androidInit = AndroidInitializationSettings('@mipmap/ic_launcher');
    await _local.initialize(
      const InitializationSettings(android: androidInit),
      onDidReceiveNotificationResponse: (resp) {
        if (resp.payload == null || resp.payload!.isEmpty) return;
        try {
          final decoded = jsonDecode(resp.payload!);
          if (decoded is Map) {
            _handlePayloadTap(Map<String, dynamic>.from(decoded));
          }
        } catch (_) {}
      },
    );

    final androidPlugin = _local
        .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin>();
    if (androidPlugin == null) return;

    await androidPlugin.createNotificationChannel(
      const AndroidNotificationChannel(
        NotificationRouter.channelQueue,
        'Queue Alerts',
        description: 'Slot reminders and turn-is-near alerts',
        importance: Importance.high,
      ),
    );
    await androidPlugin.createNotificationChannel(
      const AndroidNotificationChannel(
        NotificationRouter.channelCalls,
        'Voice Calls',
        description: 'Incoming LiveKit calls from farmers and centres',
        importance: Importance.max,
      ),
    );
    await androidPlugin.createNotificationChannel(
      const AndroidNotificationChannel(
        NotificationRouter.channelComplaints,
        'Complaint Updates',
        description: 'Updates on filed procurement complaints',
        importance: Importance.defaultImportance,
      ),
    );
    await androidPlugin.createNotificationChannel(
      const AndroidNotificationChannel(
        NotificationRouter.channelAnnouncements,
        'Announcements',
        description: 'TNCSC procurement announcements',
        importance: Importance.defaultImportance,
      ),
    );
  }

  Future<void> _showForegroundNotification(RemoteMessage message) async {
    final notif = message.notification;
    if (notif == null) return;
    final channelId = NotificationRouter.channelForEvent(
      message.data['event']?.toString(),
    );
    await _local.show(
      message.hashCode,
      notif.title ?? 'HarvQ',
      notif.body ?? '',
      NotificationDetails(
        android: AndroidNotificationDetails(
          channelId,
          channelId,
          importance: channelId == NotificationRouter.channelCalls
              ? Importance.max
              : Importance.high,
          priority: Priority.high,
        ),
      ),
      payload: jsonEncode(message.data),
    );
  }

  void _handlePayloadTap(Map<String, dynamic> data) {
    final role = _ref.read(authControllerProvider).session?.role;
    final route = NotificationRouter.resolveRoute(data, currentRole: role);
    if (route != null && mounted) {
      state = state.copyWith(pendingRoute: route);
    }
  }

  void consumePendingRoute() {
    if (state.pendingRoute != null) {
      state = state.copyWith(clearPendingRoute: true);
    }
  }

  /// Contextual opt-in triggered ONLY by user tapping Enable Notifications.
  Future<void> requestOptIn() async {
    if (!_initialized && state.availability == PushAvailability.unavailable) {
      return;
    }
    final status = await Permission.notification.request();
    if (!mounted) return;
    if (status.isGranted) {
      final token =
          await FirebaseMessaging.instance.getToken().catchError((_) => null);
      state = state.copyWith(
        availability: PushAvailability.enabled,
        token: token,
        bannerDismissed: true,
      );
      if (token != null &&
          _ref.read(authControllerProvider).isAuthenticated) {
        await _registerWithBackend(token);
      }
    } else if (status.isPermanentlyDenied) {
      state = state.copyWith(availability: PushAvailability.permanentlyDenied);
    } else {
      state = state.copyWith(availability: PushAvailability.denied);
    }
  }

  Future<void> dismissBanner() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_dismissedKey, true);
    if (mounted) state = state.copyWith(bannerDismissed: true);
  }

  Future<void> _registerWithBackend(String token) async {
    try {
      await _ref.read(apiClientProvider).dio.post<dynamic>(
        '/push/device-token',
        data: {'token': token, 'platform': 'android'},
      );
    } catch (_) {}
  }

  Future<void> unregisterCurrentToken() async {
    final tok = state.token;
    if (tok == null || tok.isEmpty) return;
    try {
      await _ref.read(apiClientProvider).dio.delete<dynamic>(
        '/push/device-token',
        data: {'token': tok},
      );
    } catch (_) {}
    if (mounted) {
      state = state.copyWith(clearToken: true);
    }
  }

  @override
  void dispose() {
    _refreshSub?.cancel();
    _fgSub?.cancel();
    _tapSub?.cancel();
    super.dispose();
  }
}

final pushControllerProvider =
    StateNotifierProvider<PushController, PushState>((ref) {
  return PushController(ref);
});
