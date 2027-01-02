import 'package:flutter_test/flutter_test.dart';
import 'package:harvq_mobile/features/public/kiosk_logic.dart';

void main() {
  test('KioskLogic.verifyExitPin validates default and trimmed PIN', () {
    expect(KioskLogic.verifyExitPin('2603'), isTrue);
    expect(KioskLogic.verifyExitPin(' 2603 '), isTrue);
    expect(KioskLogic.verifyExitPin('1234'), isFalse);
  });

  test('KioskLogic.shouldResetForIdle triggers after timeout', () {
    final start = DateTime(2027, 1, 2, 10, 0, 0);
    expect(
      KioskLogic.shouldResetForIdle(
        lastInteraction: start,
        now: start.add(const Duration(seconds: 30)),
      ),
      isFalse,
    );
    expect(
      KioskLogic.shouldResetForIdle(
        lastInteraction: start,
        now: start.add(const Duration(seconds: 60)),
      ),
      isTrue,
    );
  });
}
