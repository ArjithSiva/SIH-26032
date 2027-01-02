import 'package:flutter_test/flutter_test.dart';
import 'package:harvq_mobile/features/officer/officer_queue_logic.dart';

void main() {
  group('OfficerQueueLogic', () {
    test('canCheckIn allows only booked waiting bookings on today IST', () {
      expect(
        OfficerQueueLogic.canCheckIn(
          {'procurementStage': 'booked', 'queueStatus': 'waiting', 'date': '2027-01-02'},
          todayIso: '2027-01-02',
        ),
        isTrue,
      );
      expect(
        OfficerQueueLogic.canCheckIn(
          {'procurementStage': 'booked', 'queueStatus': 'waiting', 'date': '2027-01-03'},
          todayIso: '2027-01-02',
        ),
        isFalse,
      );
    });

    test('follows forward-only procurement stage transitions', () {
      expect(
        OfficerQueueLogic.nextStageFor({
          'procurementStage': 'checked_in',
          'queueStatus': 'processing',
          'paymentStatus': 'pending',
        }),
        'weighing',
      );
      expect(
        OfficerQueueLogic.nextStageFor({
          'procurementStage': 'weighing',
          'queueStatus': 'processing',
          'paymentStatus': 'pending',
        }),
        'quality_verification',
      );
      expect(
        OfficerQueueLogic.nextStageFor({
          'procurementStage': 'quality_verification',
          'queueStatus': 'processing',
          'paymentStatus': 'pending',
        }),
        'procurement_completed',
      );
    });

    test('locks stage & quantity edits after payment requested', () {
      final paid = {
        'procurementStage': 'weighing',
        'queueStatus': 'processing',
        'paymentStatus': 'processing',
      };
      expect(OfficerQueueLogic.nextStageFor(paid), isNull);
      expect(OfficerQueueLogic.canRecordQuantity(paid), isFalse);
    });

    test('canRequestPayment only when procurement_completed and pending', () {
      expect(
        OfficerQueueLogic.canRequestPayment({
          'procurementStage': 'procurement_completed',
          'paymentStatus': 'pending',
        }),
        isTrue,
      );
      expect(
        OfficerQueueLogic.canRequestPayment({
          'procurementStage': 'weighing',
          'paymentStatus': 'pending',
        }),
        isFalse,
      );
    });
  });
}
