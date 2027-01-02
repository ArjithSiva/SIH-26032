import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/auth/auth_controller.dart';
import '../../core/auth/auth_models.dart';
import '../../core/config/app_config.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import '../auth/language_picker_sheet.dart';

/// Phase 1 authenticated landing shell for Farmer, Officer, and Admin.
/// Replaced incrementally by full screens in Phases 2–5.
class RolePlaceholderScreen extends ConsumerWidget {
  final UserRole expectedRole;
  final String nextPhaseNote;

  const RolePlaceholderScreen({
    super.key,
    required this.expectedRole,
    required this.nextPhaseNote,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tokens;
    final auth = ref.watch(authControllerProvider);
    final i18n = ref.watch(i18nProvider);
    final session = auth.session;

    final roleLabel = switch (expectedRole) {
      UserRole.farmer => 'Farmer',
      UserRole.officer => 'Procurement Officer',
      UserRole.admin => 'State Admin',
    };

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            const HarvqLogo(size: 32),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                '${AppConfig.appName} · $roleLabel',
                style: Theme.of(context).textTheme.titleMedium,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: 12),
            child: Center(child: LanguageIconButton()),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            HarvqCard(
              strongBorder: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  HarvqBadge(
                    label: 'Signed in · $roleLabel',
                    icon: LucideIcons.shieldCheck,
                  ),
                  const SizedBox(height: 12),
                  Text(
                    session?.displayName ?? roleLabel,
                    style: Theme.of(context).textTheme.headlineMedium,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    i18n.tx('Session is stored securely using Android Keystore encryption.'),
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 14),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: t.surfaceAlt,
                      borderRadius: BorderRadius.circular(t.radiusSm),
                      border: Border.all(color: t.border, width: 1),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Version: ${AppConfig.appVersion} (${AppConfig.versionCode})',
                          style: context.monoStyle(fontSize: 12),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Language: ${i18n.lang.toUpperCase()}',
                          style: context.monoStyle(fontSize: 12),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Push (FCM): Disabled until Phase 6',
                          style: context.monoStyle(fontSize: 12, color: t.muted),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            HarvqBanner(
              message: nextPhaseNote,
              icon: LucideIcons.layers,
              isInfo: true,
            ),
            const SizedBox(height: 20),
            HarvqButton(
              label: i18n.tx('Sign Out'),
              icon: LucideIcons.logOut,
              variant: HarvqButtonVariant.outline,
              onPressed: () async {
                await ref.read(authControllerProvider.notifier).logout();
                if (context.mounted) context.go('/farmer/login');
              },
            ),
          ],
        ),
      ),
    );
  }
}
