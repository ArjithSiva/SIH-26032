enum CallPhase {
  idle,
  connecting,
  ringing,
  connected,
  reconnecting,
  ended,
  error,
}

class CallState {
  final CallPhase phase;
  final String? bookingId;
  final String? label;
  final bool muted;
  final bool speakerOn;
  final int elapsedSeconds;
  final String? errorMessage;

  const CallState({
    this.phase = CallPhase.idle,
    this.bookingId,
    this.label,
    this.muted = false,
    this.speakerOn = false,
    this.elapsedSeconds = 0,
    this.errorMessage,
  });

  bool get isActive =>
      phase == CallPhase.connecting ||
      phase == CallPhase.ringing ||
      phase == CallPhase.connected ||
      phase == CallPhase.reconnecting;

  bool get isVisible => phase != CallPhase.idle;

  String get statusText => switch (phase) {
        CallPhase.idle => '',
        CallPhase.connecting => 'Connecting…',
        CallPhase.ringing => 'Waiting for them to join…',
        CallPhase.connected => 'Connected',
        CallPhase.reconnecting => 'Reconnecting…',
        CallPhase.ended => 'Call ended',
        CallPhase.error => errorMessage ?? 'Could not start the call.',
      };

  String get formattedDuration {
    final mins = (elapsedSeconds ~/ 60).toString().padLeft(2, '0');
    final secs = (elapsedSeconds % 60).toString().padLeft(2, '0');
    return '$mins:$secs';
  }

  CallState copyWith({
    CallPhase? phase,
    String? bookingId,
    String? label,
    bool? muted,
    bool? speakerOn,
    int? elapsedSeconds,
    String? errorMessage,
    bool clearError = false,
  }) {
    return CallState(
      phase: phase ?? this.phase,
      bookingId: bookingId ?? this.bookingId,
      label: label ?? this.label,
      muted: muted ?? this.muted,
      speakerOn: speakerOn ?? this.speakerOn,
      elapsedSeconds: elapsedSeconds ?? this.elapsedSeconds,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

/// Pure helper matching backend `callService.js`:
/// Officer sees "Join call" for 10 minutes after farmer presses "Call centre".
bool isBookingCallRinging(Map<String, dynamic> booking, {DateTime? now}) {
  final qs = (booking['queueStatus'] ?? '').toString();
  if (qs != 'waiting' && qs != 'processing') return false;
  final raw = booking['callRequestedAt']?.toString();
  if (raw == null || raw.isEmpty) return false;
  final dt = DateTime.tryParse(raw);
  if (dt == null) return false;
  final diff = (now ?? DateTime.now()).toUtc().difference(dt.toUtc());
  return !diff.isNegative && diff < const Duration(minutes: 10);
}
