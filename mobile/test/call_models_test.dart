import 'package:flutter_test/flutter_test.dart';
import 'package:harvq_mobile/features/calls/call_models.dart';

void main() {
  group('CallState', () {
    test('formats elapsed duration mm:ss cleanly', () {
      const s = CallState(phase: CallPhase.connected, elapsedSeconds: 125);
      expect(s.isActive, isTrue);
      expect(s.isVisible, isTrue);
      expect(s.formattedDuration, '02:05');
    });

    test('error state is visible but not active', () {
      const s = CallState(
        phase: CallPhase.error,
        errorMessage: 'Microphone permission denied.',
      );
      expect(s.isActive, isFalse);
      expect(s.isVisible, isTrue);
      expect(s.statusText, 'Microphone permission denied.');
    });
  });

  group('isBookingCallRinging', () {
    test('true within 10 minutes for open bookings', () {
      final now = DateTime.utc(2027, 1, 2, 12, 5);
      final req = DateTime.utc(2027, 1, 2, 12, 0).toIso8601String();
      expect(
        isBookingCallRinging(
          {'queueStatus': 'waiting', 'callRequestedAt': req},
          now: now,
        ),
        isTrue,
      );
    });

    test('false after 10 minutes or on closed bookings', () {
      final now = DateTime.utc(2027, 1, 2, 12, 11);
      final req = DateTime.utc(2027, 1, 2, 12, 0).toIso8601String();
      expect(
        isBookingCallRinging(
          {'queueStatus': 'waiting', 'callRequestedAt': req},
          now: now,
        ),
        isFalse,
      );
      expect(
        isBookingCallRinging(
          {'queueStatus': 'completed', 'callRequestedAt': DateTime.utc(2027, 1, 2, 12, 10).toIso8601String()},
          now: now,
        ),
        isFalse,
      );
    });
  });
}
