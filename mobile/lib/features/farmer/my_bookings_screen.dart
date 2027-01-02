import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/i18n/i18n_controller.dart';
import '../../core/offline/booking_state.dart';
import '../../core/speech/speak_button.dart';
import '../../core/speech/speech_builders.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import 'farmer_data_provider.dart';

class MyBookingsScreen extends ConsumerStatefulWidget {
  const MyBookingsScreen({super.key});

  @override
  ConsumerState<MyBookingsScreen> createState() => _MyBookingsScreenState();
}

class _MyBookingsScreenState extends ConsumerState<MyBookingsScreen> {
  String _filter = 'all';

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final state = ref.watch(farmerBookingsProvider);

    final filtered = state.items.where((b) {
      if (_filter == 'all') return true;
      final label = BookingState.statusLabel(b).toLowerCase();
      return switch (_filter) {
        'active' => label == 'booked' ||
            label == 'checked in' ||
            label == 'now called' ||
            label == 'processing' ||
            label == 'late arrival',
        'completed' => label == 'completed',
        'closed' => label == 'cancelled' || label == 'missed',
        _ => true,
      };
    }).toList();

    return RefreshIndicator(
      color: t.primary,
      onRefresh: () => ref.read(farmerBookingsProvider.notifier).load(),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  i18n.tx('My Bookings'),
                  style: Theme.of(context).textTheme.headlineMedium,
                ),
              ),
              if (state.fromCache)
                HarvqBadge(
                  label: i18n.tx('Saved offline'),
                  background: t.accentLight,
                  foreground: t.accent,
                ),
            ],
          ),
          const SizedBox(height: 12),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                ('all', i18n.tx('All')),
                ('active', i18n.tx('Active')),
                ('completed', i18n.tx('Completed')),
                ('closed', i18n.tx('Missed / Cancelled')),
              ].map((entry) {
                final active = _filter == entry.$1;
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: HarvqCard(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    color: active ? t.primary : t.surface,
                    strongBorder: active,
                    onTap: () => setState(() => _filter = entry.$1),
                    child: Text(
                      entry.$2,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: active ? t.surface : t.ink,
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 14),
          if (state.error != null) ...[
            HarvqBanner(message: state.error!, icon: LucideIcons.circleAlert, isError: true),
            const SizedBox(height: 12),
          ],
          if (state.loading && state.items.isEmpty)
            Column(
              children: List.generate(
                3,
                (_) => const Padding(
                  padding: EdgeInsets.only(bottom: 10),
                  child: HarvqShimmerBox(height: 108, radius: 10),
                ),
              ),
            )
          else if (filtered.isEmpty)
            HarvqCard(
              child: Text(
                i18n.tx('No bookings match this filter.'),
                style: TextStyle(color: t.muted, fontSize: 13),
              ),
            )
          else
            ...filtered.asMap().entries.map((entry) {
              final idx = entry.key;
              final b = entry.value;
              final token = (b['token'] ?? '').toString();
              final status = BookingState.statusLabel(b);
              final isAlert = status == 'Missed' || status == 'Cancelled' || status == 'Late arrival';
              final centreName = b['centre'] is Map
                  ? (b['centre']['name'] ?? 'TNCSC DPC').toString()
                  : 'TNCSC DPC';
              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: HarvqCard(
                  strongBorder: status == 'Booked' || status == 'Checked in' || status == 'Now called',
                  onTap: token.isEmpty ? null : () => context.push('/farmer/track/$token'),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          HarvqBadge(
                            label: status,
                            background: isAlert ? t.accentLight : t.primaryLight,
                            foreground: isAlert ? t.accent : t.primary,
                          ),
                          const Spacer(),
                          SpeakButton(
                            id: 'booking-card-$idx',
                            text: SpeechBuilders.booking(b, lang: i18n.lang),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(
                        token,
                        style: context.monoStyle(fontSize: 14, fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        centreName,
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        '${b['date'] ?? ''} · ${b['startTime'] ?? ''}–${b['endTime'] ?? ''} · ${b['crop'] ?? ''} (${b['plannedQuantity'] ?? b['quantity'] ?? '-'} bags)',
                        style: context.monoStyle(fontSize: 11, color: t.muted),
                      ),
                    ],
                  ),
                ),
              );
            }),
        ],
      ),
    );
  }
}
