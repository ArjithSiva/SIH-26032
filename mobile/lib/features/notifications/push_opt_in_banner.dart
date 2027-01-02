import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:permission_handler/permission_handler.dart';

import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import 'push_controller.dart';

/// Contextual notification opt-in banner shown after sign-in (never cold launch).
class PushOptInBanner extends ConsumerWidget {
  const PushOptInBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final push = ref.watch(pushControllerProvider);
    final t = context.tokens;

    if (push.bannerDismissed ||
        push.availability == PushAvailability.unknown ||
        push.availability == PushAvailability.unavailable ||
        push.availability == PushAvailability.enabled) {
      return const SizedBox.shrink();
    }

    final permDenied =
        push.availability == PushAvailability.permanentlyDenied;

    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: HarvqCard(
        color: t.primaryLight,
        strongBorder: true,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(LucideIcons.bellRing, size: 17, color: t.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    permDenied
                        ? 'Notifications blocked in Settings'
                        : 'Enable queue & call alerts',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: t.primary,
                    ),
                  ),
                ),
                IconButton(
                  onPressed: () =>
                      ref.read(pushControllerProvider.notifier).dismissBanner(),
                  icon: Icon(LucideIcons.x, size: 16, color: t.muted),
                ),
              ],
            ),
            const SizedBox(height: 4),
            const Text(
              'Get notified when your turn is near, a call arrives, or a complaint is updated.',
              style: TextStyle(fontSize: 12),
            ),
            const SizedBox(height: 10),
            HarvqButton(
              label: permDenied ? 'Open Android Settings' : 'Enable Alerts',
              icon: permDenied ? LucideIcons.settings : LucideIcons.bell,
              fullWidth: false,
              onPressed: permDenied
                  ? openAppSettings
                  : () => ref.read(pushControllerProvider.notifier).requestOptIn(),
            ),
          ],
        ),
      ),
    );
  }
}
