import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/speech/speak_button.dart';
import '../../core/speech/speech_builders.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import 'farmer_data_provider.dart';

Future<void> showFarmerNotificationsSheet(BuildContext context, WidgetRef ref) {
  ref.invalidate(farmerNotificationsProvider);
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: context.tokens.surface,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(
        top: Radius.circular(context.tokens.radiusLg),
      ),
      side: BorderSide(color: context.tokens.borderStrong, width: 1),
    ),
    builder: (_) => const _NotificationsSheetBody(),
  );
}

class _NotificationsSheetBody extends ConsumerWidget {
  const _NotificationsSheetBody();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final asyncItems = ref.watch(farmerNotificationsProvider);
    final farmerId = ref.watch(authControllerProvider).session?.userId;

    return SafeArea(
      child: SizedBox(
        height: MediaQuery.sizeOf(context).height * 0.65,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      i18n.tx('Notifications'),
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ),
                  if (farmerId != null)
                    TextButton(
                      onPressed: () async {
                        try {
                          await ref
                              .read(apiClientProvider)
                              .dio
                              .delete<dynamic>('/notifications/farmer/$farmerId');
                          ref.invalidate(farmerNotificationsProvider);
                        } catch (_) {}
                      },
                      child: Text(
                        i18n.tx('Clear all'),
                        style: TextStyle(color: t.danger, fontSize: 13),
                      ),
                    ),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    icon: Icon(LucideIcons.x, color: t.muted),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Expanded(
                child: asyncItems.when(
                  loading: () => ListView.separated(
                    itemCount: 4,
                    separatorBuilder: (_, _) => const SizedBox(height: 10),
                    itemBuilder: (_, _) => const HarvqShimmerBox(height: 68, radius: 10),
                  ),
                  error: (_, _) => Center(
                    child: Text(i18n.tx('Could not load notifications.')),
                  ),
                  data: (items) {
                    if (items.isEmpty) {
                      return Center(
                        child: Text(
                          i18n.tx('No notifications yet.'),
                          style: TextStyle(color: t.muted),
                        ),
                      );
                    }
                    return ListView.separated(
                      itemCount: items.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 10),
                      itemBuilder: (_, idx) {
                        final n = items[idx];
                        final message = (n['message'] ?? n['body'] ?? '').toString();
                        final channel = (n['channel'] ?? 'app').toString().toUpperCase();
                        final speech = SpeechBuilders.notice(message: message);
                        return HarvqCard(
                          padding: const EdgeInsets.all(12),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  HarvqBadge(label: channel),
                                  const Spacer(),
                                  SpeakButton(
                                    id: 'notif-sheet-$idx',
                                    text: speech,
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Text(
                                message,
                                style: const TextStyle(fontSize: 13, height: 1.4),
                              ),
                            ],
                          ),
                        );
                      },
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
