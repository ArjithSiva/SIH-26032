import '../../core/offline/booking_state.dart';

/// Pure officer queue state transitions matching `procurementController.js`
/// and `frontend/src/pages/officer/Dashboard.jsx`.
class OfficerQueueLogic {
  static const Map<String, String> nextStageMap = {
    'checked_in': 'weighing',
    'weighing': 'quality_verification',
    'quality_verification': 'procurement_completed',
  };

  static const Map<String, String> nextStageLabels = {
    'checked_in': 'Start Weighing',
    'weighing': 'Mark Quality Verified',
    'quality_verification': 'Complete Procurement',
  };

  static String stageLabel(String? stage) {
    return switch (stage) {
      'booked' => 'Booked',
      'checked_in' => 'Checked In',
      'weighing' => 'Weighing',
      'quality_verification' => 'Quality Verification',
      'procurement_completed' => 'Procurement Completed',
      'payment_processing' => 'Payment Processing',
      'payment_completed' => 'Payment Completed',
      _ => (stage ?? '').replaceAll('_', ' '),
    };
  }

  static bool canCheckIn(Map<String, dynamic> b, {String? todayIso}) {
    final today = todayIso ?? BookingState.todayIST();
    return b['procurementStage'] == 'booked' &&
        b['queueStatus'] == 'waiting' &&
        b['date'] == today;
  }

  static bool canCallNext(Map<String, dynamic> b) {
    return b['procurementStage'] == 'checked_in' && b['queueStatus'] == 'waiting';
  }

  static bool canMarkAbsent(Map<String, dynamic> b) {
    return b['procurementStage'] == 'checked_in' && b['queueStatus'] == 'waiting';
  }

  static String? nextStageFor(Map<String, dynamic> b) {
    final qs = (b['queueStatus'] ?? '').toString();
    if (qs == 'cancelled' || qs == 'absent' || qs == 'completed') return null;
    final pay = (b['paymentStatus'] ?? 'pending').toString();
    if (pay != 'pending' && pay != 'not_applicable') return null;
    final stage = (b['procurementStage'] ?? '').toString();
    return nextStageMap[stage];
  }

  static bool canRecordQuantity(Map<String, dynamic> b) {
    final stage = (b['procurementStage'] ?? '').toString();
    final qs = (b['queueStatus'] ?? '').toString();
    final pay = (b['paymentStatus'] ?? 'pending').toString();
    return stage != 'booked' &&
        qs != 'cancelled' &&
        qs != 'absent' &&
        (pay == 'pending' || pay == 'not_applicable');
  }

  static bool canRequestPayment(Map<String, dynamic> b) {
    return b['procurementStage'] == 'procurement_completed' &&
        (b['paymentStatus'] == 'pending' || b['paymentStatus'] == null);
  }
}
