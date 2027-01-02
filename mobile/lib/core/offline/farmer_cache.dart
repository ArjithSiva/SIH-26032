import 'dart:convert';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// User-scoped offline cache for farmer bookings & gate passes.
/// All keys use the `harvq_offline_` prefix so `AuthStorage.purgeOfflineCaches()`
/// automatically wipes them on logout or user switch.
class FarmerCache {
  static String _bookingsKey(String farmerId) => 'harvq_offline_bookings_$farmerId';
  static String _passKey(String token) => 'harvq_offline_pass_${token.toUpperCase()}';

  Future<void> saveBookings(String farmerId, List<Map<String, dynamic>> bookings) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_bookingsKey(farmerId), jsonEncode({
      'savedAt': DateTime.now().toUtc().toIso8601String(),
      'items': bookings,
    }));
    // Also snapshot each booking by token so offline QR Gate Pass opens directly.
    for (final b in bookings) {
      final tok = b['token']?.toString();
      if (tok != null && tok.isNotEmpty) {
        await saveGatePass(tok, {'booking': b});
      }
    }
  }

  Future<({List<Map<String, dynamic>> items, DateTime? savedAt})> readBookings(
    String farmerId,
  ) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_bookingsKey(farmerId));
    if (raw == null || raw.isEmpty) return (items: <Map<String, dynamic>>[], savedAt: null);
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map) {
        final rawItems = decoded['items'];
        final items = rawItems is List
            ? rawItems.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
            : <Map<String, dynamic>>[];
        final savedAt = DateTime.tryParse(decoded['savedAt']?.toString() ?? '');
        return (items: items, savedAt: savedAt);
      }
    } catch (_) {}
    return (items: <Map<String, dynamic>>[], savedAt: null);
  }

  Future<void> saveGatePass(String token, Map<String, dynamic> payload) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _passKey(token),
      jsonEncode({
        'savedAt': DateTime.now().toUtc().toIso8601String(),
        'payload': payload,
      }),
    );
  }

  Future<({Map<String, dynamic>? payload, DateTime? savedAt})> readGatePass(
    String token,
  ) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_passKey(token));
    if (raw == null || raw.isEmpty) return (payload: null, savedAt: null);
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map && decoded['payload'] is Map) {
        return (
          payload: Map<String, dynamic>.from(decoded['payload'] as Map),
          savedAt: DateTime.tryParse(decoded['savedAt']?.toString() ?? ''),
        );
      }
    } catch (_) {}
    return (payload: null, savedAt: null);
  }
}

final farmerCacheProvider = Provider<FarmerCache>((ref) => FarmerCache());
