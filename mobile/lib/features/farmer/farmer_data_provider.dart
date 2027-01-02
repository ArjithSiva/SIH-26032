import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/offline/farmer_cache.dart';

class FarmerBookingsState {
  final List<Map<String, dynamic>> items;
  final bool loading;
  final bool fromCache;
  final DateTime? savedAt;
  final String? error;

  const FarmerBookingsState({
    this.items = const [],
    this.loading = false,
    this.fromCache = false,
    this.savedAt,
    this.error,
  });

  FarmerBookingsState copyWith({
    List<Map<String, dynamic>>? items,
    bool? loading,
    bool? fromCache,
    DateTime? savedAt,
    String? error,
    bool clearError = false,
  }) {
    return FarmerBookingsState(
      items: items ?? this.items,
      loading: loading ?? this.loading,
      fromCache: fromCache ?? this.fromCache,
      savedAt: savedAt ?? this.savedAt,
      error: clearError ? null : (error ?? this.error),
    );
  }
}

class FarmerBookingsController extends StateNotifier<FarmerBookingsState> {
  final Ref _ref;

  FarmerBookingsController(this._ref) : super(const FarmerBookingsState()) {
    load();
  }

  Future<void> load() async {
    final farmerId = _ref.read(authControllerProvider).session?.userId;
    if (farmerId == null || farmerId.isEmpty) return;

    state = state.copyWith(loading: true, clearError: true);
    final cache = _ref.read(farmerCacheProvider);

    try {
      final res = await _ref.read(apiClientProvider).dio.get<dynamic>(
            '/bookings/farmer/$farmerId',
          );
      final raw = res.data is List ? res.data as List : const [];
      final items =
          raw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
      await cache.saveBookings(farmerId, items);
      if (mounted) {
        state = FarmerBookingsState(
          items: items,
          loading: false,
          fromCache: false,
          savedAt: DateTime.now(),
        );
      }
    } catch (e) {
      final cached = await cache.readBookings(farmerId);
      if (mounted) {
        if (cached.items.isNotEmpty) {
          state = FarmerBookingsState(
            items: cached.items,
            loading: false,
            fromCache: true,
            savedAt: cached.savedAt,
          );
        } else {
          state = state.copyWith(
            loading: false,
            error: ApiClient.messageFrom(e, fallback: 'Could not load bookings.'),
          );
        }
      }
    }
  }
}

final farmerBookingsProvider =
    StateNotifierProvider<FarmerBookingsController, FarmerBookingsState>(
  (ref) => FarmerBookingsController(ref),
);

final activeAnnouncementsProvider =
    FutureProvider<List<Map<String, dynamic>>>((ref) async {
  try {
    final res = await ref
        .read(apiClientProvider)
        .dio
        .get<dynamic>('/announcements/active');
    final raw = res.data is List ? res.data as List : const [];
    return raw
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .where((a) {
          final audience = (a['audience'] ?? 'all').toString().toLowerCase();
          return audience == 'all' || audience == 'farmer';
        })
        .toList();
  } catch (_) {
    return const [];
  }
});

final cropRatesProvider =
    FutureProvider<List<Map<String, dynamic>>>((ref) async {
  final res =
      await ref.read(apiClientProvider).dio.get<dynamic>('/admin/crop-rates');
  final raw = res.data is List ? res.data as List : const [];
  return raw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
});

final farmerNotificationsProvider =
    FutureProvider<List<Map<String, dynamic>>>((ref) async {
  final farmerId = ref.watch(authControllerProvider).session?.userId;
  if (farmerId == null) return const [];
  try {
    final res = await ref
        .read(apiClientProvider)
        .dio
        .get<dynamic>('/notifications/farmer/$farmerId');
    final raw = res.data is List ? res.data as List : const [];
    return raw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  } catch (_) {
    return const [];
  }
});
