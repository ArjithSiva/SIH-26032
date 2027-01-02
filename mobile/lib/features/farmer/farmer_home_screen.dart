import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/auth_controller.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/offline/booking_state.dart';
import '../../core/speech/speak_button.dart';
import '../../core/speech/speech_builders.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import '../notifications/push_opt_in_banner.dart';
import 'farmer_data_provider.dart';

class FarmerHomeScreen extends ConsumerWidget {
  final ValueChanged<int> onNavigateTab;
  const FarmerHomeScreen({super.key, required this.onNavigateTab});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final auth = ref.watch(authControllerProvider);
    final bookingsState = ref.watch(farmerBookingsProvider);
    final announcementsAsync = ref.watch(activeAnnouncementsProvider);
    final notifAsync = ref.watch(farmerNotificationsProvider);

    final activeBooking = bookingsState.items.cast<Map<String, dynamic>?>().firstWhere(
      (b) {
        if (b == null) return false;
        final qs = (b['queueStatus'] ?? '').toString();
        final st = (b['procurementStage'] ?? '').toString();
        return qs != 'cancelled' && qs != 'absent' && qs != 'missed' && st != 'completed';
      },
      orElse: () => null,
    );

    return RefreshIndicator(
      color: t.primary,
      onRefresh: () async {
        await ref.read(farmerBookingsProvider.notifier).load();
        ref.invalidate(activeAnnouncementsProvider);
        ref.invalidate(farmerNotificationsProvider);
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            '${i18n.tx('Welcome')}, ${auth.session?.displayName ?? 'Farmer'}',
            style: Theme.of(context).textTheme.headlineMedium,
          ),
          const SizedBox(height: 4),
          Text(
            i18n.tx('Manage your procurement slots, QR gate pass, and payments.'),
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 14),
          const PushOptInBanner(),

          // Announcements with Read-Aloud
          announcementsAsync.when(
            loading: () => const SizedBox.shrink(),
            error: (_, _) => const SizedBox.shrink(),
            data: (items) {
              if (items.isEmpty) return const SizedBox.shrink();
              final a = items.first;
              final title = (a['title'] ?? 'Announcement').toString();
              final body = (a['message'] ?? a['body'] ?? '').toString();
              return Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: HarvqCard(
                  color: t.accentLight,
                  strongBorder: true,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(LucideIcons.megaphone, size: 17, color: t.accent),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              title,
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: t.accent,
                              ),
                            ),
                          ),
                          SpeakButton(
                            id: 'home-announcement',
                            text: SpeechBuilders.notice(title: title, body: body),
                          ),
                        ],
                      ),
                      if (body.isNotEmpty) ...[
                        const SizedBox(height: 6),
                        Text(body, style: const TextStyle(fontSize: 13, height: 1.4)),
                      ],
                    ],
                  ),
                ),
              );
            },
          ),

          // Active Gate Pass Card
          if (bookingsState.loading && bookingsState.items.isEmpty)
            const HarvqShimmerBox(height: 140, radius: 10)
          else if (activeBooking != null) ...[
            HarvqCard(
              strongBorder: true,
              color: t.primaryLight,
              onTap: () {
                final tok = activeBooking['token']?.toString();
                if (tok != null) context.push('/farmer/track/$tok');
              },
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      HarvqBadge(
                        label: BookingState.statusLabel(activeBooking),
                        background: t.surface,
                        icon: LucideIcons.qrCode,
                      ),
                      if (bookingsState.fromCache) ...[
                        const SizedBox(width: 8),
                        HarvqBadge(
                          label: i18n.tx('Saved offline'),
                          background: t.accentLight,
                          foreground: t.accent,
                        ),
                      ],
                      const Spacer(),
                      SpeakButton(
                        id: 'home-active-pass',
                        text: SpeechBuilders.gatePass(activeBooking, lang: i18n.lang),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    (activeBooking['token'] ?? '').toString(),
                    style: context.monoStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                      color: t.primary,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    activeBooking['centre'] is Map
                        ? (activeBooking['centre']['name'] ?? 'TNCSC DPC').toString()
                        : 'TNCSC DPC',
                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${activeBooking['date'] ?? ''} · ${activeBooking['startTime'] ?? ''}–${activeBooking['endTime'] ?? ''}',
                    style: context.monoStyle(fontSize: 12, color: t.muted),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Text(
                        i18n.tx('Tap to open QR Gate Pass & live queue'),
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: t.primary,
                        ),
                      ),
                      const SizedBox(width: 4),
                      Icon(LucideIcons.chevronRight, size: 15, color: t.primary),
                    ],
                  ),
                ],
              ),
            ),
          ] else
            HarvqCard(
              strongBorder: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    i18n.tx('No active slot booked'),
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    i18n.tx('Reserve a procurement slot at your nearest DPC to get an offline QR Gate Pass.'),
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 12),
                  HarvqButton(
                    label: i18n.tx('Book a Slot'),
                    icon: LucideIcons.calendarPlus,
                    onPressed: () => onNavigateTab(1),
                  ),
                ],
              ),
            ),

          const SizedBox(height: 16),

          // Quick Actions
          Text(
            i18n.tx('Quick actions'),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 10),
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 1.55,
            children: [
              _QuickActionTile(
                icon: LucideIcons.calendarPlus,
                label: i18n.tx('Book Slot'),
                onTap: () => onNavigateTab(1),
              ),
              _QuickActionTile(
                icon: LucideIcons.ticket,
                label: i18n.tx('My Bookings'),
                onTap: () => onNavigateTab(2),
              ),
              _QuickActionTile(
                icon: LucideIcons.indianRupee,
                label: i18n.tx('Payments'),
                onTap: () => context.push('/farmer/payments'),
              ),
              _QuickActionTile(
                icon: LucideIcons.settings,
                label: i18n.tx('Settings'),
                onTap: () => context.push('/farmer/settings'),
              ),
            ],
          ),

          const SizedBox(height: 18),

          // Recent Notifications Preview
          Text(
            i18n.tx('Recent updates'),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 10),
          notifAsync.when(
            loading: () => const HarvqShimmerBox(height: 64, radius: 10),
            error: (_, _) => const SizedBox.shrink(),
            data: (items) {
              if (items.isEmpty) {
                return HarvqCard(
                  child: Text(
                    i18n.tx('No recent updates.'),
                    style: TextStyle(color: t.muted, fontSize: 13),
                  ),
                );
              }
              return Column(
                children: items.take(3).toList().asMap().entries.map((entry) {
                  final idx = entry.key;
                  final n = entry.value;
                  final msg = (n['message'] ?? n['body'] ?? '').toString();
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: HarvqCard(
                      padding: const EdgeInsets.all(12),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Text(
                              msg,
                              style: const TextStyle(fontSize: 13, height: 1.4),
                            ),
                          ),
                          const SizedBox(width: 8),
                          SpeakButton(
                            id: 'home-notif-$idx',
                            text: SpeechBuilders.notice(message: msg),
                          ),
                        ],
                      ),
                    ),
                  );
                }).toList(),
              );
            },
          ),
        ],
      ),
    );
  }
}

class _QuickActionTile extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  const _QuickActionTile({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return HarvqCard(
      padding: const EdgeInsets.all(14),
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: t.primaryLight,
              borderRadius: BorderRadius.circular(t.radiusSm),
            ),
            child: Icon(icon, size: 18, color: t.primary),
          ),
          Text(
            label,
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
            overflow: TextOverflow.ellipsis,
          ),
        ],
      ),
    );
  }
}
