import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import 'auth_models.dart';
import 'auth_storage.dart';

class AuthState {
  final bool initialized;
  final AuthSession? session;
  final bool showV2UpgradeNotice;

  const AuthState({
    this.initialized = false,
    this.session,
    this.showV2UpgradeNotice = false,
  });

  bool get isAuthenticated => session != null;

  AuthState copyWith({
    bool? initialized,
    AuthSession? session,
    bool clearSession = false,
    bool? showV2UpgradeNotice,
  }) {
    return AuthState(
      initialized: initialized ?? this.initialized,
      session: clearSession ? null : (session ?? this.session),
      showV2UpgradeNotice: showV2UpgradeNotice ?? this.showV2UpgradeNotice,
    );
  }
}

class AuthController extends StateNotifier<AuthState> {
  final AuthStorage _storage;
  final ApiClient _api;

  AuthController(this._storage, this._api) : super(const AuthState()) {
    _hydrate();
  }

  Future<void> _hydrate() async {
    final session = await _storage.readSession();
    final seenNotice = await _storage.hasSeenV2UpgradeNotice();
    state = AuthState(
      initialized: true,
      session: session,
      // Only show the TWA -> native notice when no native session exists yet.
      showV2UpgradeNotice: !seenNotice && session == null,
    );
    if (session?.role == UserRole.farmer && session?.userId != null) {
      await refreshFarmerProfile();
    }
  }

  Future<void> dismissV2UpgradeNotice() async {
    await _storage.markV2UpgradeNoticeSeen();
    state = state.copyWith(showV2UpgradeNotice: false);
  }

  Future<void> login(String token, Map<String, dynamic> profile, UserRole role) async {
    final session = AuthSession(token: token, role: role, profile: profile);
    await _storage.saveSession(session);
    await _storage.markV2UpgradeNoticeSeen();
    state = state.copyWith(
      initialized: true,
      session: session,
      showV2UpgradeNotice: false,
    );
  }

  Future<void> updateProfile(Map<String, dynamic> changes) async {
    final current = state.session;
    if (current == null) return;
    final next = current.copyWith(
      profile: {...current.profile, ...changes},
    );
    await _storage.saveSession(next);
    state = state.copyWith(session: next);
  }

  Future<void> logout() async {
    await _storage.clearSession();
    state = state.copyWith(clearSession: true);
  }

  Future<void> refreshFarmerProfile() async {
    final current = state.session;
    if (current == null || current.role != UserRole.farmer || current.userId == null) {
      return;
    }
    try {
      final res = await _api.dio.get<dynamic>('/farmers/${current.userId}');
      if (res.data is Map && res.data['_id'] != null) {
        await updateProfile(Map<String, dynamic>.from(res.data as Map));
      }
    } catch (_) {
      // Offline or transient error: keep cached session intact.
    }
  }
}

final authControllerProvider = StateNotifierProvider<AuthController, AuthState>((ref) {
  return AuthController(
    ref.watch(authStorageProvider),
    ref.watch(apiClientProvider),
  );
});
