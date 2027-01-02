import '../../core/auth/auth_models.dart';

/// Pure notification payload -> route resolver with strict role guards.
/// Prevents stale or wrong-role notification taps from leaking across accounts.
class NotificationRouter {
  static const String channelQueue = 'harvq_queue';
  static const String channelCalls = 'harvq_calls';
  static const String channelComplaints = 'harvq_complaints';
  static const String channelAnnouncements = 'harvq_announcements';

  static String channelForEvent(String? event) {
    final e = (event ?? '').toLowerCase();
    if (e.contains('call')) return channelCalls;
    if (e.contains('complaint')) return channelComplaints;
    if (e.contains('announcement')) return channelAnnouncements;
    return channelQueue;
  }

  /// Resolves an FCM `data` payload to an in-app GoRouter route,
  /// returning `null` if the payload is malformed or targets another role.
  static String? resolveRoute(
    Map<String, dynamic>? data, {
    required UserRole? currentRole,
  }) {
    if (data == null || data.isEmpty || currentRole == null) return null;

    final targetRoleStr = data['role']?.toString().trim().toLowerCase();
    if (targetRoleStr != null &&
        targetRoleStr.isNotEmpty &&
        targetRoleStr != currentRole.nameKey) {
      return null;
    }

    final event = (data['event'] ?? '').toString().toLowerCase();
    final token = (data['token'] ?? '').toString().trim();

    switch (currentRole) {
      case UserRole.farmer:
        if (token.isNotEmpty) {
          return '/farmer/track/${Uri.encodeComponent(token)}';
        }
        return '/farmer/home';
      case UserRole.officer:
        return '/officer/dashboard';
      case UserRole.admin:
        if (event.contains('complaint')) return '/admin';
        return '/admin';
    }
  }
}
