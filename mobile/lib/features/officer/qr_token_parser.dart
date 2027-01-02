/// Pure QR token parsing & validation helpers matching `OfficerQRScanner.jsx`.
class QrTokenParser {
  static final _trackUrlRe = RegExp(
    r'/farmer/track/([^/?#\s]+)',
    caseSensitive: false,
  );
  static final _tokenFormatRe = RegExp(
    r'^[A-Z]{2,6}-\d{2,4}-\d{8}-[A-Z0-9]+-S\d+-Q\d+$',
    caseSensitive: false,
  );

  /// Extracts a normalized token string from either a raw Phase 2 QR pass
  /// (e.g. `TNJ-014-20260908-PADDY-S3-Q05`) or a web `/farmer/track/<token>` URL.
  static String extractToken(String? rawScan) {
    final s = (rawScan ?? '').trim();
    if (s.isEmpty) return '';
    final m = _trackUrlRe.firstMatch(s);
    if (m != null) {
      return Uri.decodeComponent(m.group(1)!).trim().toUpperCase();
    }
    return s.toUpperCase();
  }

  /// True when the extracted string matches HarvQ's token format.
  static bool isValidFormat(String token) {
    return _tokenFormatRe.hasMatch(token.trim());
  }
}

enum ScanValidationStatus {
  valid,
  alreadyCheckedIn,
  wrongCentre,
  expiredOrClosed,
  invalidPayload,
  notFound,
}

class ScanValidationResult {
  final ScanValidationStatus status;
  final String message;

  const ScanValidationResult(this.status, this.message);

  bool get canCheckIn => status == ScanValidationStatus.valid;
}

/// Evaluates whether a resolved booking can be checked in at [officerCentreId].
ScanValidationResult validateBookingForCheckIn(
  Map<String, dynamic> booking, {
  required String? officerCentreId,
  required String todayIst,
}) {
  final qs = (booking['queueStatus'] ?? '').toString();
  final stage = (booking['procurementStage'] ?? '').toString();
  final date = (booking['date'] ?? '').toString();

  final centreVal = booking['centre'];
  final bookingCentreId = centreVal is Map
      ? (centreVal['_id'] ?? centreVal['id'] ?? '').toString()
      : centreVal?.toString() ?? '';

  if (officerCentreId != null &&
      officerCentreId.isNotEmpty &&
      bookingCentreId.isNotEmpty &&
      bookingCentreId != officerCentreId) {
    return const ScanValidationResult(
      ScanValidationStatus.wrongCentre,
      'This token belongs to another procurement centre.',
    );
  }

  if (qs == 'cancelled' || qs == 'absent' || qs == 'missed') {
    return ScanValidationResult(
      ScanValidationStatus.expiredOrClosed,
      'This booking is closed ($qs).',
    );
  }

  if (stage != 'booked') {
    return const ScanValidationResult(
      ScanValidationStatus.alreadyCheckedIn,
      'Already checked in.',
    );
  }

  if (date.isNotEmpty && date != todayIst) {
    return ScanValidationResult(
      ScanValidationStatus.expiredOrClosed,
      'Token date is $date (check-in is only allowed on the booked date).',
    );
  }

  return const ScanValidationResult(
    ScanValidationStatus.valid,
    'Valid token — ready to check in.',
  );
}
