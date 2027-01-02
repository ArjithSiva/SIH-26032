import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// True when the device appears offline (no Wi-Fi/mobile/ethernet transport).
final isOfflineProvider = StreamProvider<bool>((ref) async* {
  final connectivity = Connectivity();
  final initial = await connectivity.checkConnectivity();
  yield _isNone(initial);
  await for (final results in connectivity.onConnectivityChanged) {
    yield _isNone(results);
  }
});

bool _isNone(List<ConnectivityResult> results) {
  return results.isEmpty || results.every((r) => r == ConnectivityResult.none);
}
