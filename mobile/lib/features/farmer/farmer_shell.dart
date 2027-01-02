import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/offline/connectivity_provider.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import '../auth/language_picker_sheet.dart';
import 'book_slot_screen.dart';
import 'farmer_data_provider.dart';
import 'farmer_home_screen.dart';
import 'farmer_profile_screen.dart';
import 'my_bookings_screen.dart';
import 'notifications_sheet.dart';

/// Main Farmer shell with 5 bottom tabs (Home, Book, Bookings, Agri AI, Profile),
/// offline banner, language switcher, and notifications sheet.
class FarmerShellScreen extends ConsumerStatefulWidget {
  final int initialIndex;
  const FarmerShellScreen({super.key, this.initialIndex = 0});

  @override
  ConsumerState<FarmerShellScreen> createState() => _FarmerShellScreenState();
}

class _FarmerShellScreenState extends ConsumerState<FarmerShellScreen> {
  late int _index;

  @override
  void initState() {
    super.initState();
    _index = widget.initialIndex;
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final isOffline = ref.watch(isOfflineProvider).valueOrNull ?? false;
    final notifCount = ref.watch(farmerNotificationsProvider).valueOrNull?.length ?? 0;

    final tabs = [
      FarmerHomeScreen(
        onNavigateTab: (i) => setState(() => _index = i),
      ),
      const BookSlotScreen(),
      const MyBookingsScreen(),
      const _AgriAiPhasePlaceholder(),
      const FarmerProfileScreen(),
    ];

    final navItems = [
      (icon: LucideIcons.house, label: i18n.tx('Home')),
      (icon: LucideIcons.calendarPlus, label: i18n.tx('Book')),
      (icon: LucideIcons.ticket, label: i18n.tx('Bookings')),
      (icon: LucideIcons.sparkles, label: i18n.tx('Agri AI')),
      (icon: LucideIcons.user, label: i18n.tx('Profile')),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            const HarvqLogo(size: 32),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                AppConfig.appName,
                style: Theme.of(context).textTheme.titleMedium,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
        actions: [
          const Center(child: LanguageIconButton()),
          const SizedBox(width: 6),
          IconButton(
            onPressed: () => showFarmerNotificationsSheet(context, ref),
            tooltip: i18n.tx('Notifications'),
            icon: Stack(
              clipBehavior: Clip.none,
              children: [
                Icon(LucideIcons.bell, size: 20, color: t.ink),
                if (notifCount > 0)
                  Positioned(
                    right: -5,
                    top: -5,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
                      decoration: BoxDecoration(
                        color: t.accent,
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: t.surface, width: 1),
                      ),
                      child: Text(
                        notifCount > 9 ? '9+' : '$notifCount',
                        style: TextStyle(
                          fontSize: 9,
                          fontWeight: FontWeight.w700,
                          color: t.surface,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 6),
        ],
      ),
      body: Column(
        children: [
          if (isOffline)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
              color: t.accentLight,
              child: Row(
                children: [
                  Icon(LucideIcons.wifiOff, size: 14, color: t.accent),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      i18n.tx('Offline — showing saved bookings and QR Gate Pass'),
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: t.accent,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          Expanded(
            child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 160),
              child: KeyedSubtree(
                key: ValueKey(_index),
                child: tabs[_index],
              ),
            ),
          ),
        ],
      ),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: t.surface,
          border: Border(top: BorderSide(color: t.border, width: 1)),
        ),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 64,
            child: Row(
              children: List.generate(navItems.length, (i) {
                final item = navItems[i];
                final active = i == _index;
                return Expanded(
                  child: InkWell(
                    onTap: () => setState(() => _index = i),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: active ? t.primaryLight : Colors.transparent,
                            borderRadius: BorderRadius.circular(t.radiusSm),
                          ),
                          child: Icon(
                            item.icon,
                            size: 19,
                            color: active ? t.primary : t.muted,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          item.label,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                            color: active ? t.primary : t.muted,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }),
            ),
          ),
        ),
      ),
    );
  }
}

class _AgriAiPhasePlaceholder extends StatelessWidget {
  const _AgriAiPhasePlaceholder();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: const [
        HarvqBanner(
          message:
              'Agri AI Suite (crop recommender, 16-day rain risk, photo check, voice assistant, and insights) arrives in Phase 3.',
          icon: LucideIcons.sparkles,
          isInfo: true,
        ),
      ],
    );
  }
}
