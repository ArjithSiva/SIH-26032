/// Port of `frontend/src/utils/speechText.js`.
/// Strips Aadhaar, bank account/IFSC, and Patta/Chitta/land details before TTS
/// while strictly preserving booking tokens, dates, times, and queue numbers.
class SpeechSanitizer {
  static final _bookingTokenRe = RegExp(
    r'\b[A-Z]{2,6}-\d{2,4}-\d{8}-[A-Z0-9]+-S\d+-Q\d+\b',
    caseSensitive: false,
  );
  static final _dateRe = RegExp(r'\b(?:\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{4})\b');
  static final _timeRe = RegExp(r'\b\d{1,2}:\d{2}(?:\s*[–-]\s*\d{1,2}:\d{2})?\b');

  static final _labeledPiiRe = RegExp(
    [
      r'\b(?:aadhaa?r|uidai)\b(?:\s*(?:no\.?|number|id))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,16}',
      r'ஆதார்(?:\s*(?:எண்|நம்பர்))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,16}',
      r'\b(?:bank\s*account|account|a\/c|acct)\b(?:\s*(?:no\.?|number))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,22}',
      r'வங்கி\s*கணக்கு(?:\s*(?:எண்|நம்பர்))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,22}',
      r'\b(?:ifsc)\b(?:\s*code)?\s*[:#-]?\s*[A-Za-z0-9]{4,14}',
      r'ஐஎஃப்எஸ்சி(?:\s*(?:குறியீடு|கோட்))?\s*[:#-]?\s*[A-Za-z0-9]{4,14}',
      r'\b(?:patta|chitta|survey|sub[\s-]*division|land\s*(?:no\.?|number|id|doc|record|area))\b(?:\s*(?:no\.?|number|id))?\s*[:#-]?\s*[A-Za-z0-9/\-]{1,20}',
      r'(?:பட்டா|சிட்டா|சர்வே)(?:\s*(?:எண்|நம்பர்))?\s*[:#-]?\s*[A-Za-z0-9/\-]{1,20}',
      r'\bmasked\b\s+(?:[xX*]{4,}[\s-]?\d{3,6})',
    ].join('|'),
    caseSensitive: false,
    unicode: true,
  );

  static final _standaloneIfscRe = RegExp(r'\b[A-Z]{4}0[A-Z0-9]{6}\b', caseSensitive: false);
  static final _standaloneAadhaarRe = RegExp(r'\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b');
  static final _maskedIdRe = RegExp(r'\b(?:X{4,}|\*{4,})[\s-]?\d{3,6}\b', caseSensitive: false);
  static final _standaloneBankAcctRe = RegExp(r'\b\d{9,18}\b');
  static final _speakableCharRe = RegExp(r'[\p{L}\p{N}]', unicode: true);

  static String sanitizeForSpeech(String? rawText) {
    final input = (rawText ?? '').trim();
    if (input.isEmpty) return '';

    final store = <_Placeholder>[];
    var text = input;

    text = _protect(text, _bookingTokenRe, 'HVQTOK', store);
    text = _protect(text, _dateRe, 'HVQDATE', store);
    text = _protect(text, _timeRe, 'HVQTIME', store);

    text = text.replaceAll(_labeledPiiRe, ' ');
    text = text.replaceAll(_standaloneIfscRe, ' ');
    text = text.replaceAll(_standaloneAadhaarRe, ' ');
    text = text.replaceAll(_maskedIdRe, ' ');
    text = text.replaceAll(_standaloneBankAcctRe, ' ');

    text = text
        .replaceAll(RegExp(r'\(\s*[-,.:;/]*\s*\)'), ' ')
        .replaceAll(RegExp(r'([,.:;|•])\s*([,.:;|•])+'), r'$1')
        .replaceAll(RegExp(r'^\s*[,.:;|•\-–—]+\s*', multiLine: true), '')
        .replaceAll(RegExp(r'\s*[,:|•\-–—]+\s*$', multiLine: true), '')
        .replaceAll(RegExp(r'[ \t]{2,}'), ' ')
        .replaceAll(RegExp(r'\s+\.'), '.')
        .trim();

    for (var i = store.length - 1; i >= 0; i--) {
      text = text.replaceAll(store[i].key, store[i].value);
    }
    return text.trim();
  }

  static bool hasSpeakableText(String? rawText) {
    final cleaned = sanitizeForSpeech(rawText);
    if (cleaned.isEmpty) return false;
    return _speakableCharRe.hasMatch(cleaned);
  }

  static String formatTokenForSpeech(String? token, {String lang = 'en'}) {
    final raw = (token ?? '').trim();
    if (raw.isEmpty) return '';

    final m = RegExp(
      r'^([A-Z]{2,6})-(\d{2,4})-(\d{4})(\d{2})(\d{2})-([A-Z0-9]+)-S(\d+)-Q(\d+)$',
      caseSensitive: false,
    ).firstMatch(raw);

    if (m == null) {
      return raw
          .replaceAll('-', ', ')
          .replaceAllMapped(RegExp(r'([A-Za-z])(\d)'), (x) => '${x[1]} ${x[2]}');
    }

    final prefix = m.group(1)!.toUpperCase().split('').join(' ');
    final centreNo = m.group(2)!;
    final yyyy = m.group(3)!;
    final mm = m.group(4)!;
    final dd = m.group(5)!;
    final crop = m.group(6)!;
    final slotNo = int.parse(m.group(7)!);
    final queueNo = int.parse(m.group(8)!);
    final cropWord = crop[0].toUpperCase() + crop.substring(1).toLowerCase();
    final isTamil = lang.toLowerCase().startsWith('ta');

    if (isTamil) {
      return '$prefix, $centreNo, $dd-$mm-$yyyy, $cropWord, ஸ்லாட் $slotNo, வரிசை $queueNo';
    }
    return '$prefix, $centreNo, $yyyy-$mm-$dd, $cropWord, slot $slotNo, queue $queueNo';
  }
}

class _Placeholder {
  final String key;
  final String value;
  const _Placeholder(this.key, this.value);
}

String _protect(String text, RegExp regex, String prefix, List<_Placeholder> store) {
  return text.replaceAllMapped(regex, (m) {
    final key = '__${prefix}_${store.length}__';
    store.add(_Placeholder(key, m.group(0)!));
    return key;
  });
}
