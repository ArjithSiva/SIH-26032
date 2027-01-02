import 'speech_sanitizer.dart';

/// Builders matching `frontend/src/utils/speechText.js` for safe, clear read-aloud.
class SpeechBuilders {
  static String notice({String? title, String? body, String? message}) {
    final parts = [title, body, message]
        .map((p) => (p ?? '').trim())
        .where((p) => p.isNotEmpty)
        .toList();
    return SpeechSanitizer.sanitizeForSpeech(parts.join('. '));
  }

  static String booking(Map<String, dynamic>? booking, {String lang = 'en'}) {
    if (booking == null) return '';
    final isTamil = lang.toLowerCase().startsWith('ta');
    final parts = <String>[];

    final token = booking['token']?.toString();
    if (token != null && token.isNotEmpty) {
      final tText = SpeechSanitizer.formatTokenForSpeech(token, lang: lang);
      parts.add(isTamil ? 'டோக்கன் $tText' : 'Token $tText');
    }

    final centreName = booking['centre'] is Map
        ? (booking['centre']['name']?.toString() ?? 'TNCSC DPC')
        : 'TNCSC DPC';
    parts.add(isTamil ? 'மையம் $centreName' : 'Centre $centreName');

    final date = booking['date']?.toString();
    if (date != null && date.isNotEmpty) {
      parts.add(isTamil ? 'தேதி $date' : 'Date $date');
    }

    final start = booking['startTime']?.toString() ?? '';
    final end = booking['endTime']?.toString() ?? '';
    if (start.isNotEmpty) {
      final range = end.isEmpty
          ? start
          : (isTamil ? '$start முதல் $end வரை' : '$start to $end');
      parts.add(isTamil ? 'நேரம் $range' : 'Time $range');
    }

    final status = booking['queueStatus']?.toString();
    if (status != null && status.isNotEmpty) {
      parts.add(isTamil ? 'நிலை $status' : 'Status $status');
    }

    return SpeechSanitizer.sanitizeForSpeech(parts.join('. '));
  }

  static String gatePass(Map<String, dynamic>? booking, {String lang = 'en'}) {
    if (booking == null) return '';
    final isTamil = lang.toLowerCase().startsWith('ta');
    final base = SpeechBuilders.booking(booking, lang: lang);
    final crop = booking['crop']?.toString() ?? '';
    if (crop.isEmpty) return base;
    final qty = booking['plannedQuantity'] ?? booking['quantity'];
    final unit = booking['unit']?.toString() ?? 'bags';
    final extra = qty != null
        ? (isTamil ? 'பயிர் $crop, $qty $unit' : 'Crop $crop, $qty $unit')
        : (isTamil ? 'பயிர் $crop' : 'Crop $crop');
    return SpeechSanitizer.sanitizeForSpeech('$base. $extra');
  }

  static String queue(
    Map<String, dynamic>? booking,
    Map<String, dynamic>? queue, {
    String lang = 'en',
  }) {
    if (booking == null) return '';
    final isTamil = lang.toLowerCase().startsWith('ta');
    final parts = <String>[];

    final token = booking['token']?.toString();
    if (token != null && token.isNotEmpty) {
      final tText = SpeechSanitizer.formatTokenForSpeech(token, lang: lang);
      parts.add(isTamil ? 'டோக்கன் $tText' : 'Token $tText');
    }
    if (queue != null) {
      final ahead = num.tryParse(queue['aheadCount']?.toString() ?? '');
      if (ahead != null) {
        if (isTamil) {
          parts.add(
            ahead == 0 ? 'அடுத்தது உங்கள் முறை' : 'உங்களுக்கு முன் $ahead விவசாயிகள் உள்ளனர்',
          );
        } else {
          parts.add(
            ahead == 0
                ? 'You are next in queue'
                : '$ahead ${ahead == 1 ? 'farmer' : 'farmers'} ahead',
          );
        }
      }
      final wait = num.tryParse(queue['estimatedWaitMinutes']?.toString() ?? '');
      if (wait != null) {
        parts.add(
          isTamil
              ? 'மதிப்பிடப்பட்ட காத்திருப்பு நேரம் $wait நிமிடங்கள்'
              : 'Estimated wait $wait minutes',
        );
      }
    }
    return SpeechSanitizer.sanitizeForSpeech(parts.join('. '));
  }
}
