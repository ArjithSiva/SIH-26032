import 'package:flutter_test/flutter_test.dart';
import 'package:harvq_mobile/core/auth/auth_models.dart';
import 'package:harvq_mobile/features/notifications/notification_router.dart';
import 'package:harvq_mobile/features/notifications/push_controller.dart';

void main() {
  group('NotificationRouter.channelForEvent', () {
    test('maps events to distinct Android channels', () {
      expect(NotificationRouter.channelForEvent('call_requested'), 'harvq_calls');
      expect(NotificationRouter.channelForEvent('complaint_resolved'), 'harvq_complaints');
      expect(NotificationRouter.channelForEvent('announcement_new'), 'harvq_announcements');
      expect(NotificationRouter.channelForEvent('turn_alert'), 'harvq_queue');
      expect(NotificationRouter.channelForEvent(null), 'harvq_queue');
    });
  });

  group('NotificationRouter.resolveRoute', () {
    test('routes farmer with token to gate pass track screen', () {
      expect(
        NotificationRouter.resolveRoute(
          {'role': 'farmer', 'event': 'turn_alert', 'token': 'TNJ-001-20270102-PADDY-S1-Q01'},
          currentRole: UserRole.farmer,
        ),
        '/farmer/track/TNJ-001-20270102-PADDY-S1-Q01',
      );
      expect(
        NotificationRouter.resolveRoute(
          {'role': 'farmer', 'event': 'announcement'},
          currentRole: UserRole.farmer,
        ),
        '/farmer/home',
      );
    });

    test('routes officer and admin to their respective dashboards', () {
      expect(
        NotificationRouter.resolveRoute(
          {'role': 'officer', 'event': 'call_requested'},
          currentRole: UserRole.officer,
        ),
        '/officer/dashboard',
      );
      expect(
        NotificationRouter.resolveRoute(
          {'role': 'admin', 'event': 'complaint_created'},
          currentRole: UserRole.admin,
        ),
        '/admin',
      );
    });

    test('blocks wrong-role, unauthenticated, and empty payloads', () {
      expect(
        NotificationRouter.resolveRoute(
          {'role': 'admin', 'event': 'complaint_created'},
          currentRole: UserRole.farmer,
        ),
        isNull,
      );
      expect(
        NotificationRouter.resolveRoute(
          {'role': 'officer', 'event': 'call_requested'},
          currentRole: null,
        ),
        isNull,
      );
      expect(
        NotificationRouter.resolveRoute({}, currentRole: UserRole.farmer),
        isNull,
      );
    });
  });

  group('PushState lifecycle', () {
    test('clears token and pending route cleanly', () {
      const s = PushState(
        availability: PushAvailability.enabled,
        token: 'abc-token',
        pendingRoute: '/farmer/home',
      );
      final cleared = s.copyWith(clearToken: true, clearPendingRoute: true);
      expect(cleared.token, isNull);
      expect(cleared.pendingRoute, isNull);
    });
  });
}
