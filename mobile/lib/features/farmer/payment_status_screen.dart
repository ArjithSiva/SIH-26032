import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/i18n/i18n_controller.dart';
import '../../core/offline/booking_state.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import 'farmer_data_provider.dart';

class PaymentStatusScreen extends ConsumerWidget {
  const PaymentStatusScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final state = ref.watch(farmerBookingsProvider);

    final rows = state.items.where((b) {
      final pay = (b['paymentStatus'] ?? '').toString();
      final stage = (b['procurementStage'] ?? '').toString();
      return pay.isNotEmpty || stage == 'procured' || stage == 'completed';
    }).toList();

    return Scaffold(
      appBar: AppBar(title: Text(i18n.tx('Payment Status'))),
      body: SafeArea(
        child: RefreshIndicator(
          color: t.primary,
          onRefresh: () => ref.read(farmerBookingsProvider.notifier).load(),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (rows.isEmpty)
                HarvqCard(
                  child: Text(
                    i18n.tx('No procurement payments yet. Completed weighments appear here.'),
                    style: TextStyle(color: t.muted, fontSize: 13),
                  ),
                )
              else
                ...rows.map((b) {
                  final payStatus = (b['paymentStatus'] ?? 'pending').toString();
                  final amount = num.tryParse(b['paymentAmount']?.toString() ?? '') ??
                      num.tryParse(b['totalAmount']?.toString() ?? '');
                  final isDone = payStatus == 'completed';
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: HarvqCard(
                      strongBorder: isDone,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              HarvqBadge(
                                label: payStatus.toUpperCase(),
                                background: isDone ? t.successLight : t.accentLight,
                                foreground: isDone ? t.success : t.accent,
                                icon: isDone
                                    ? LucideIcons.circleCheck
                                    : LucideIcons.clock,
                              ),
                              const Spacer(),
                              if (amount != null)
                                Text(
                                  '₹${NumberFormat('#,##0').format(amount)}',
                                  style: context.monoStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w700,
                                    color: t.primary,
                                  ),
                                ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            (b['token'] ?? '').toString(),
                            style: context.monoStyle(fontSize: 13, fontWeight: FontWeight.w600),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            '${b['crop'] ?? ''} · ${b['date'] ?? ''} · ${BookingState.statusLabel(b)}',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ),
                  );
                }),
            ],
          ),
        ),
      ),
    );
  }
}
