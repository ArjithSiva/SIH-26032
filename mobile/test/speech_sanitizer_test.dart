import 'package:flutter_test/flutter_test.dart';
import 'package:harvq_mobile/core/speech/speech_sanitizer.dart';

void main() {
  group('SpeechSanitizer', () {
    test('strips Aadhaar, bank account, IFSC, and Patta/Chitta details', () {
      const input =
          'Booking confirmed. Aadhaar: 1234 5678 9012. Account: 123456789012. IFSC: SBIN0001234. Patta No: 45/2A.';
      final out = SpeechSanitizer.sanitizeForSpeech(input);
      expect(out, isNot(contains('1234 5678 9012')));
      expect(out, isNot(contains('123456789012')));
      expect(out, isNot(contains('SBIN0001234')));
      expect(out, isNot(contains('45/2A')));
      expect(out, contains('Booking confirmed'));
    });

    test('strips Tamil labeled sensitive details', () {
      const input = 'டோக்கன் உறுதி. ஆதார் எண்: 1234 5678 9012. பட்டா எண்: 123/4.';
      final out = SpeechSanitizer.sanitizeForSpeech(input);
      expect(out, isNot(contains('1234 5678 9012')));
      expect(out, isNot(contains('123/4')));
      expect(out, contains('டோக்கன் உறுதி'));
    });

    test('preserves booking token, date, and time range', () {
      const input = 'Token TNJ-014-20260908-PADDY-S3-Q05 on 2026-09-08 at 09:30-10:30';
      final out = SpeechSanitizer.sanitizeForSpeech(input);
      expect(out, contains('TNJ-014-20260908-PADDY-S3-Q05'));
      expect(out, contains('2026-09-08'));
      expect(out, contains('09:30-10:30'));
    });

    test('returns false when only PII remains', () {
      expect(SpeechSanitizer.hasSpeakableText('Aadhaar: 1234 5678 9012'), isFalse);
      expect(SpeechSanitizer.hasSpeakableText('Account: 987654321098'), isFalse);
    });

    test('formats booking token clearly for English and Tamil TTS', () {
      final en = SpeechSanitizer.formatTokenForSpeech('TNJ-014-20260908-PADDY-S3-Q05', lang: 'en');
      expect(en, 'T N J, 014, 2026-09-08, Paddy, slot 3, queue 5');

      final ta = SpeechSanitizer.formatTokenForSpeech('TNJ-014-20260908-PADDY-S3-Q05', lang: 'ta');
      expect(ta, 'T N J, 014, 08-09-2026, Paddy, ஸ்லாட் 3, வரிசை 5');
    });
  });
}
