/// Pure helpers for Kiosk exit guard & idle reset logic (unit-tested).
class KioskLogic {
  static const String defaultExitPin = '2603';
  static const Duration idleResetTimeout = Duration(seconds: 60);

  /// Validates the 4-digit exit guard PIN.
  static bool verifyExitPin(String input, {String expectedPin = defaultExitPin}) {
    return input.trim() == expectedPin.trim();
  }

  /// True when an overlay/form should reset back to the live board after inactivity.
  static bool shouldResetForIdle({
    required DateTime lastInteraction,
    required DateTime now,
    Duration timeout = idleResetTimeout,
  }) {
    return now.difference(lastInteraction) >= timeout;
  }
}
