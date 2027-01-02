import 'package:flutter_test/flutter_test.dart';
import 'package:harvq_mobile/core/i18n/i18n_controller.dart';

void main() {
  test('flattenLocaleMap converts nested JSON maps to dot keys', () {
    final flat = flattenLocaleMap({
      'nav': {'home': 'Home', 'book': 'Book Slot'},
      'title': 'HarvQ',
    });
    expect(flat['nav.home'], 'Home');
    expect(flat['nav.book'], 'Book Slot');
    expect(flat['title'], 'HarvQ');
  });

  test('I18nState interpolates {param} placeholders', () {
    const s = I18nState(
      lang: 'en',
      strings: {'queue.ahead': '{count} farmers ahead of you'},
    );
    expect(s.t('queue.ahead', params: {'count': '3'}), '3 farmers ahead of you');
  });
}
