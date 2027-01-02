import 'package:flutter_test/flutter_test.dart';
import 'package:harvq_mobile/core/auth/auth_models.dart';
import 'package:harvq_mobile/features/admin/admin_logic.dart';

void main() {
  group('AdminLogic.filterComplaints', () {
    final items = [
      {
        'status': 'open',
        'category': 'Queue delay',
        'message': 'Long wait at counter',
        'centre': {'name': 'Thanjavur DPC'},
      },
      {
        'status': 'resolved',
        'category': 'Weighing issue',
        'message': 'Scale checked and fixed',
        'centre': {'name': 'Madurai DPC'},
      },
    ];

    test('filters by status and search query', () {
      expect(AdminLogic.filterComplaints(items, status: 'all').length, 2);
      expect(AdminLogic.filterComplaints(items, status: 'open').length, 1);
      expect(AdminLogic.filterComplaints(items, query: 'madurai').length, 1);
      expect(AdminLogic.filterComplaints(items, status: 'open', query: 'madurai'), isEmpty);
    });
  });

  group('AdminLogic analytics helpers', () {
    test('topDistricts groups and sorts descending', () {
      final top = AdminLogic.topDistricts([
        {'district': 'Thanjavur'},
        {'district': 'Thanjavur'},
        {'district': 'Madurai'},
        {'district': 'Thanjavur'},
        {'district': 'Erode'},
      ], limit: 2);
      expect(top.first.key, 'Thanjavur');
      expect(top.first.value, 3);
      expect(top.length, 2);
    });

    test('countByField counts values with fallback', () {
      final counts = AdminLogic.countByField([
        {'status': 'open'},
        {'status': 'open'},
        {'status': null},
      ], 'status', fallback: 'open');
      expect(counts['open'], 3);
    });
  });

  group('AdminLogic.canAccessRoute', () {
    test('strictly protects /admin, /officer, and /farmer routes', () {
      expect(AdminLogic.canAccessRoute(UserRole.admin, '/admin'), isTrue);
      expect(AdminLogic.canAccessRoute(UserRole.farmer, '/admin'), isFalse);
      expect(AdminLogic.canAccessRoute(UserRole.officer, '/admin'), isFalse);

      expect(AdminLogic.canAccessRoute(UserRole.officer, '/officer/dashboard'), isTrue);
      expect(AdminLogic.canAccessRoute(UserRole.farmer, '/officer/dashboard'), isFalse);
      expect(AdminLogic.canAccessRoute(UserRole.farmer, '/officer/login'), isTrue);

      expect(AdminLogic.canAccessRoute(UserRole.farmer, '/farmer/home'), isTrue);
      expect(AdminLogic.canAccessRoute(UserRole.officer, '/farmer/home'), isFalse);
      expect(AdminLogic.canAccessRoute(null, '/kiosk/ARY-001'), isTrue);
    });
  });
}
