import '../../core/auth/auth_models.dart';

/// Pure helpers for Admin filtering, analytics grouping, and strict role guards.
class AdminLogic {
  static const List<String> complaintStatuses = [
    'all',
    'open',
    'in_review',
    'resolved',
  ];

  static String complaintStatusLabel(String? status) {
    return switch ((status ?? 'open').toLowerCase()) {
      'open' => 'Open',
      'in_review' => 'In Review',
      'resolved' => 'Resolved',
      'rejected' => 'Rejected',
      _ => (status ?? 'Open').replaceAll('_', ' '),
    };
  }

  static List<Map<String, dynamic>> filterComplaints(
    List<Map<String, dynamic>> items, {
    String status = 'all',
    String query = '',
  }) {
    final s = status.toLowerCase();
    final q = query.trim().toLowerCase();
    return items.where((c) {
      if (s != 'all' && (c['status'] ?? 'open').toString().toLowerCase() != s) {
        return false;
      }
      if (q.isEmpty) return true;
      final msg = (c['message'] ?? '').toString().toLowerCase();
      final cat = (c['category'] ?? '').toString().toLowerCase();
      final centre = c['centre'] is Map
          ? (c['centre']['name'] ?? '').toString().toLowerCase()
          : '';
      return msg.contains(q) || cat.contains(q) || centre.contains(q);
    }).toList();
  }

  /// Groups centres by district and returns the top [limit] sorted descending.
  static List<MapEntry<String, int>> topDistricts(
    List<Map<String, dynamic>> centres, {
    int limit = 6,
  }) {
    final counts = <String, int>{};
    for (final c in centres) {
      final d = (c['district'] ?? 'Unknown').toString().trim();
      final key = d.isEmpty ? 'Unknown' : d;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    final sorted = counts.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    return sorted.take(limit).toList();
  }

  /// Counts items by a given string field (e.g. `status` or `paymentStatus`).
  static Map<String, int> countByField(
    List<Map<String, dynamic>> items,
    String field, {
    String fallback = 'unknown',
  }) {
    final out = <String, int>{};
    for (final item in items) {
      final val = (item[field] ?? fallback).toString().trim();
      final key = val.isEmpty ? fallback : val;
      out[key] = (out[key] ?? 0) + 1;
    }
    return out;
  }

  /// Strict route access check used by `go_router` redirect and unit tests.
  static bool canAccessRoute(UserRole? role, String location) {
    if (location.startsWith('/admin')) return role == UserRole.admin;
    if (location.startsWith('/officer')) {
      return location == '/officer/login' || role == UserRole.officer;
    }
    if (location.startsWith('/farmer')) {
      if (location == '/farmer/login' || location == '/farmer/register') {
        return true;
      }
      return role == UserRole.farmer;
    }
    return true;
  }
}
