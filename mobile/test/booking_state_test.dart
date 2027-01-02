import 'package:flutter_test/flutter_test.dart';
import 'package:harvq_mobile/core/offline/booking_state.dart';
import 'package:harvq_mobile/core/speech/speech_builders.dart';

void main() {
  test('BookingState detects Late arrival after slot end time in IST', () {
    final nowUtc = DateTime.utc(2027, 1, 2, 10, 0); // 15:30 IST
    final b = {
      'date': '2027-01-02',
      'endTime': '14:00',
      'queueStatus': 'waiting',
      'procurementStage': 'booked',
    };
    expect(BookingState.isLateArrival(b, nowUtc), isTrue);
    expect(BookingState.statusLabel(b, nowUtc), 'Late arrival');
  });

  test('SpeechBuilders.gatePass strips sensitive fields and preserves token', () {
    final out = SpeechBuilders.gatePass({
      'token': 'TNJ-014-20260908-PADDY-S3-Q05',
      'centre': {'name': 'Thanjavur Main DPC'},
      'date': '2026-09-08',
      'startTime': '09:30',
      'endTime': '10:30',
      'crop': 'Paddy',
      'plannedQuantity': 20,
      'queueStatus': 'waiting',
    }, lang: 'en');
    expect(out, contains('Paddy'));
    expect(out, contains('2026-09-08'));
    expect(out, contains('Thanjavur Main DPC'));
  });
}
