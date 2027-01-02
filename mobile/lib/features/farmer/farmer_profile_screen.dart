import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/auth_controller.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';

class FarmerProfileScreen extends ConsumerWidget {
  const FarmerProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final session = ref.watch(authControllerProvider).session;
    final p = session?.profile ?? {};

    final mobile = (p['mobileNumber'] ?? '').toString();
    final district = (p['landDistrict'] ?? p['district'] ?? '').toString();
    final taluk = (p['landTaluk'] ?? p['taluk'] ?? '').toString();

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        HarvqCard(
          strongBorder: true,
          child: Row(
            children: [
              Container(
                width: 52,
                height: 52,
                decoration: BoxDecoration(
                  color: t.primaryLight,
                  borderRadius: BorderRadius.circular(t.radiusMd),
                  border: Border.all(color: t.borderStrong, width: 1),
                ),
                child: Icon(LucideIcons.user, size: 24, color: t.primary),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      session?.displayName ?? 'Farmer',
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    if (mobile.isNotEmpty)
                      Text(
                        mobile,
                        style: context.monoStyle(fontSize: 12, color: t.muted),
                      ),
                    if (district.isNotEmpty)
                      Text(
                        taluk.isEmpty ? district : '$taluk, $district',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        _ProfileRow(
          icon: LucideIcons.map,
          title: i18n.tx('DPC Map (GPS)'),
          subtitle: i18n.tx('Find nearest procurement centres on OpenStreetMap'),
          onTap: () => context.push('/centres/map'),
        ),
        const SizedBox(height: 10),
        _ProfileRow(
          icon: LucideIcons.list,
          title: i18n.tx('Centre Schedules'),
          subtitle: i18n.tx('Browse all 873 DPCs and manage preferred centres'),
          onTap: () => context.push('/centres/schedules'),
        ),
        const SizedBox(height: 10),
        _ProfileRow(
          icon: LucideIcons.messageSquareWarning,
          title: i18n.tx('Report Complaint'),
          subtitle: i18n.tx('Attach photo evidence and track resolution'),
          onTap: () => context.push('/farmer/complaint'),
        ),
        const SizedBox(height: 10),
        _ProfileRow(
          icon: LucideIcons.indianRupee,
          title: i18n.tx('Payment Status'),
          subtitle: i18n.tx('Track procurement DBT payouts'),
          onTap: () => context.push('/farmer/payments'),
        ),
        const SizedBox(height: 10),
        _ProfileRow(
          icon: LucideIcons.settings,
          title: i18n.tx('Settings & Preferences'),
          subtitle: i18n.tx('Language, SMS/WhatsApp reminders, accessibility'),
          onTap: () => context.push('/farmer/settings'),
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
    );
  }
}

class _ProfileRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _ProfileRow({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return HarvqCard(
      onTap: onTap,
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: t.primaryLight,
              borderRadius: BorderRadius.circular(t.radiusSm),
            ),
            child: Icon(icon, size: 18, color: t.primary),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                Text(subtitle, style: Theme.of(context).textTheme.bodySmall),
              ],
            ),
          ),
          Icon(LucideIcons.chevronRight, size: 18, color: t.muted),
        ],
      ),
    );
  }
}
