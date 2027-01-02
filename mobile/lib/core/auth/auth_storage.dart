import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'auth_models.dart';

/// Encrypted token & session storage backed by Android Keystore.
/// Clears user-scoped offline caches on logout or user switch.
class AuthStorage {
  static const _tokenKey = 'harvq_jwt_token';
  static const _sessionKey = 'harvq_auth_session';
  static const _offlinePrefix = 'harvq_offline_';
  static const _v2NoticeSeenKey = 'harvq_v2_upgrade_notice_seen';

  final FlutterSecureStorage _secure = const FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  Future<String?> readToken() => _secure.read(key: _tokenKey);

  Future<AuthSession?> readSession() async {
    final raw = await _secure.read(key: _sessionKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        return AuthSession.fromJson(decoded);
      }
    } catch (_) {
      await clearSession();
    }
    return null;
  }

  Future<void> saveSession(AuthSession session) async {
    final prev = await readSession();
    if (prev?.userId != null &&
        session.userId != null &&
        prev!.userId != session.userId) {
      await purgeOfflineCaches();
    }
    await _secure.write(key: _tokenKey, value: session.token);
    await _secure.write(key: _sessionKey, value: jsonEncode(session.toJson()));
  }

  Future<void> clearSession() async {
    await _secure.delete(key: _tokenKey);
    await _secure.delete(key: _sessionKey);
    await purgeOfflineCaches();
  }

  Future<void> purgeOfflineCaches() async {
    final prefs = await SharedPreferences.getInstance();
    final keys = prefs.getKeys().where((k) => k.startsWith(_offlinePrefix)).toList();
    for (final key in keys) {
      await prefs.remove(key);
    }
  }

  /// Tracks whether the one-time v2.0 native upgrade notice has been shown.
  Future<bool> hasSeenV2UpgradeNotice() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(_v2NoticeSeenKey) ?? false;
  }

  Future<void> markV2UpgradeNoticeSeen() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_v2NoticeSeenKey, true);
  }
}
