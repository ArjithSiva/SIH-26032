import 'package:flutter_test/flutter_test.dart';
import 'package:harvq_mobile/features/officer/qr_token_parser.dart';

void main() {
  group('QrTokenParser', () {
    test('extracts raw Phase 2 QR token and normalizes case', () {
      expect(
        QrTokenParser.extractToken('  tnj-014-20260908-paddy-s3-q05  '),
        'TNJ-014-20260908-PADDY-S3-Q05',
      );
    });

    test('extracts token from web /farmer/track/ URL', () {
      expect(
        QrTokenParser.extractToken(
          'https://harvq.vercel.app/farmer/track/TNJ-014-20260908-PADDY-S3-Q05?x=1',
        ),
        'TNJ-014-20260908-PADDY-S3-Q05',
      );
    });

    test('validates HarvQ token format strictly', () {
      expect(QrTokenParser.isValidFormat('TNJ-014-20260908-PADDY-S3-Q05'), isTrue);
      expect(QrTokenParser.isValidFormat('NOT-A-TOKEN'), isFalse);
      expect(QrTokenParser.isValidFormat(''), isFalse);
    });
  });

  group('validateBookingForCheckIn', () {
    test('returns valid for today booked booking at same centre', () {
      final res = validateBookingForCheckIn(
        {
          'centre': {'_id': 'c1'},
          'queueStatus': 'waiting',
          'procurementStage': 'booked',
          'date': '2027-01-02',
        },
        officerCentreId: 'c1',
        todayIst: '2027-01-02',
      );
      expect(res.status, ScanValidationStatus.valid);
      expect(res.canCheckIn, isTrue);
    });

    test('detects wrong centre', () {
      final res = validateBookingForCheckIn(
        {
          'centre': 'other-centre',
          'queueStatus': 'waiting',
          'procurementStage': 'booked',
          'date': '2027-01-02',
        },
        officerCentreId: 'c1',
        todayIst: '2027-01-02',
      );
      expect(res.status, ScanValidationStatus.wrongCentre);
      expect(res.canCheckIn, isFalse);
    });

    test('detects already checked in', () {
      final res = validateBookingForCheckIn(
        {
          'centre': 'c1',
          'queueStatus': 'waiting',
          'procurementStage': 'checked_in',
          'date': '2027-01-02',
        },
        officerCentreId: 'c1',
        todayIst: '2027-01-02',
      );
      expect(res.status, ScanValidationStatus.alreadyCheckedIn);
      expect(res.canCheckIn, isFalse);
    });

    test('detects closed/cancelled and wrong date', () {
      final cancelled = validateBookingForCheckIn(
        {
          'centre': 'c1',
          'queueStatus': 'cancelled',
          'procurementStage': 'booked',
          'date': '2027-01-02',
        },
        officerCentreId: 'c1',
        todayIst: '2027-01-02',
      );
      expect(cancelled.status, ScanValidationStatus.expiredOrClosed);

      final wrongDate = validateBookingForCheckIn(
        {
          'centre': 'c1',
          'queueStatus': 'waiting',
          'procurementStage': 'booked',
          'date': '2027-01-05',
        },
        officerCentreId: 'c1',
        todayIst: '2027-01-02',
      );
      expect(wrongDate.status, ScanValidationStatus.expiredOrClosed);
    });
  });
}
