/// Port of `frontend/src/utils/bookingState.js`.
/// Centres run on India Standard Time (UTC+5:30), whatever the device timezone.
class BookingState {
  static String _istIso([DateTime? now]) {
    final utc = (now ?? DateTime.now()).toUtc();
    return utc.add(const Duration(hours: 5, minutes: 30)).toIso8601String();
  }

  static String todayIST({int offsetDays = 0, DateTime? now}) {
    final base = (now ?? DateTime.now()).toUtc().add(Duration(days: offsetDays));
    return _istIso(base).substring(0, 10);
  }

  static bool isLateArrival(Map<String, dynamic>? booking, [DateTime? now]) {
    if (booking == null) return false;
    if (booking['lateArrival'] == true) return true;
    if (booking['queueStatus'] != 'waiting' || booking['procurementStage'] != 'booked') {
      return false;
    }
    final iso = _istIso(now);
    final today = iso.substring(0, 10);
    final hhmm = iso.substring(11, 16);
    final date = (booking['date'] ?? '').toString();
    final endTime = (booking['endTime'] ?? '').toString();
    return date == today && endTime.isNotEmpty && hhmm.compareTo(endTime) > 0;
  }

  /// Human-readable status label matching web booking cards.
  static String statusLabel(Map<String, dynamic> booking, [DateTime? now]) {
    final queueStatus = (booking['queueStatus'] ?? '').toString();
    final stage = (booking['procurementStage'] ?? '').toString();
    if (queueStatus == 'cancelled') return 'Cancelled';
    if (queueStatus == 'absent' || queueStatus == 'missed') return 'Missed';
    if (stage == 'completed' || booking['paymentStatus'] == 'completed') {
      return 'Completed';
    }
    if (isLateArrival(booking, now)) return 'Late arrival';
    if (stage == 'weighing' || stage == 'quality_check' || stage == 'procured') {
      return 'Processing';
    }
    if (queueStatus == 'checked_in') return 'Checked in';
    if (queueStatus == 'called') return 'Now called';
    return 'Booked';
  }
}
