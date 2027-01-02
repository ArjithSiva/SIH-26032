import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/auth/auth_controller.dart';
import 'core/auth/auth_models.dart';
import 'core/config/app_config.dart';
import 'core/theme/harvq_theme.dart';
import 'features/admin/admin_logic.dart';
import 'features/admin/admin_shell.dart';
import 'features/auth/change_password_screen.dart';
import 'features/auth/farmer_login_screen.dart';
import 'features/auth/farmer_register_screen.dart';
import 'features/auth/officer_login_screen.dart';
import 'features/auth/staff_login_screen.dart';
import 'features/calls/call_bar_overlay.dart';
import 'features/farmer/farmer_shell.dart';
import 'features/farmer/farmer_settings_screen.dart';
import 'features/farmer/payment_status_screen.dart';
import 'features/farmer/report_complaint_screen.dart';
import 'features/farmer/track_booking_screen.dart';
import 'features/notifications/push_controller.dart';
import 'features/officer/officer_shell.dart';
import 'features/public/centre_map_screen.dart';
import 'features/public/centre_schedules_screen.dart';
import 'features/public/kiosk_display_screen.dart';

Page<void> _fastTransition(GoRouterState state, Widget child) {
  return CustomTransitionPage<void>(
    key: state.pageKey,
    transitionDuration: const Duration(milliseconds: 170),
    reverseTransitionDuration: const Duration(milliseconds: 140),
    child: child,
    transitionsBuilder: (context, animation, _, pageChild) {
      if (MediaQuery.disableAnimationsOf(context)) return pageChild;
      final curved = CurvedAnimation(parent: animation, curve: Curves.easeOutCubic);
      return FadeTransition(
        opacity: curved,
        child: SlideTransition(
          position: Tween<Offset>(
            begin: const Offset(0.02, 0),
            end: Offset.zero,
          ).animate(curved),
          child: pageChild,
        ),
      );
    },
  );
}

final routerProvider = Provider<GoRouter>((ref) {
  final auth = ref.watch(authControllerProvider);

  String homeForRole(UserRole role) => switch (role) {
        UserRole.farmer => '/farmer/home',
        UserRole.officer => '/officer/dashboard',
        UserRole.admin => '/admin',
      };

  return GoRouter(
    initialLocation: '/farmer/login',
    redirect: (context, state) {
      if (!auth.initialized) return null;
      final loc = state.matchedLocation;
      final session = auth.session;

      final isAuthRoute = loc == '/farmer/login' ||
          loc == '/farmer/register' ||
          loc == '/officer/login' ||
          loc == '/staff/login';

      if (session == null) {
        if (loc.startsWith('/kiosk/')) return null;
        return isAuthRoute ? null : '/farmer/login';
      }

      if (session.mustChangePassword && loc != '/change-password') {
        return '/change-password';
      }

      if (isAuthRoute) {
        return homeForRole(session.role);
      }

      if (!AdminLogic.canAccessRoute(session.role, loc)) {
        return homeForRole(session.role);
      }

      return null;
    },
    routes: [
      GoRoute(
        path: '/farmer/login',
        pageBuilder: (_, s) => _fastTransition(s, const FarmerLoginScreen()),
      ),
      GoRoute(
        path: '/farmer/register',
        pageBuilder: (_, s) => _fastTransition(s, const FarmerRegisterScreen()),
      ),
      GoRoute(
        path: '/centres/map',
        pageBuilder: (_, s) => _fastTransition(s, const CentreMapScreen()),
      ),
      GoRoute(
        path: '/centres/schedules',
        pageBuilder: (_, s) => _fastTransition(s, const CentreSchedulesScreen()),
      ),
      GoRoute(
        path: '/kiosk/:centreCode',
        pageBuilder: (_, s) => _fastTransition(
          s,
          KioskDisplayScreen(centreCode: s.pathParameters['centreCode'] ?? 'ARY-001'),
        ),
      ),
      GoRoute(
        path: '/farmer/complaint',
        pageBuilder: (_, s) => _fastTransition(s, const ReportComplaintScreen()),
      ),
      GoRoute(
        path: '/officer/login',
        pageBuilder: (_, s) => _fastTransition(s, const OfficerLoginScreen()),
      ),
      GoRoute(
        path: '/staff/login',
        pageBuilder: (_, s) => _fastTransition(s, const StaffLoginScreen()),
      ),
      GoRoute(
        path: '/change-password',
        pageBuilder: (_, s) => _fastTransition(s, const ChangePasswordScreen()),
      ),
      GoRoute(
        path: '/farmer/home',
        pageBuilder: (_, s) => _fastTransition(s, const FarmerShellScreen()),
      ),
      GoRoute(
        path: '/farmer/track/:token',
        pageBuilder: (_, s) => _fastTransition(
          s,
          TrackBookingScreen(token: s.pathParameters['token'] ?? ''),
        ),
      ),
      GoRoute(
        path: '/farmer/payments',
        pageBuilder: (_, s) => _fastTransition(s, const PaymentStatusScreen()),
      ),
      GoRoute(
        path: '/farmer/settings',
        pageBuilder: (_, s) => _fastTransition(s, const FarmerSettingsScreen()),
      ),
      GoRoute(
        path: '/officer/dashboard',
        pageBuilder: (_, s) => _fastTransition(s, const OfficerShellScreen()),
      ),
      GoRoute(
        path: '/admin',
        pageBuilder: (_, s) => _fastTransition(s, const AdminShellScreen()),
      ),
    ],
  );
});

class HarvqApp extends ConsumerWidget {
  const HarvqApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(routerProvider);
    ref.listen<PushState>(pushControllerProvider, (_, next) {
      final target = next.pendingRoute;
      if (target != null && target.isNotEmpty) {
        ref.read(pushControllerProvider.notifier).consumePendingRoute();
        router.go(target);
      }
    });
    return MaterialApp.router(
      title: AppConfig.appName,
      debugShowCheckedModeBanner: false,
      theme: buildHarvqTheme(),
      routerConfig: router,
      builder: (context, child) => CallBarOverlay(
        child: child ?? const SizedBox.shrink(),
      ),
    );
  }
}
