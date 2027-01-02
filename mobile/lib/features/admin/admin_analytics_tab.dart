import 'package:fl_chart/fl_chart.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api/api_client.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import 'admin_logic.dart';

/// Native `fl_chart` Analytics tab matching `frontend/src/components/AdminAnalytics.jsx`.
class AdminAnalyticsTab extends ConsumerStatefulWidget {
  const AdminAnalyticsTab({super.key});

  @override
  ConsumerState<AdminAnalyticsTab> createState() => _AdminAnalyticsTabState();
}

class _AdminAnalyticsTabState extends ConsumerState<AdminAnalyticsTab> {
  List<Map<String, dynamic>> _centres = [];
  List<Map<String, dynamic>> _complaints = [];
  List<Map<String, dynamic>> _payments = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final dio = ref.read(apiClientProvider).dio;
      final res = await Future.wait([
        dio.get<dynamic>('/centres').catchError((_) => throw Exception('centres')),
        dio.get<dynamic>('/complaints').catchError((_) => throw Exception('complaints')),
        dio.get<dynamic>('/payments/requests').catchError((_) => throw Exception('payments')),
      ]);
      if (!mounted) return;
      List<Map<String, dynamic>> asList(dynamic d) => d is List
          ? d.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
          : <Map<String, dynamic>>[];

      setState(() {
        _centres = asList(res[0].data);
        _complaints = asList(res[1].data);
        _payments = asList(res[2].data);
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = ApiClient.messageFrom(e, fallback: 'Could not load analytics.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final top = AdminLogic.topDistricts(_centres, limit: 6);
    final complaintCounts = AdminLogic.countByField(_complaints, 'status', fallback: 'open');
    final paymentCounts = AdminLogic.countByField(_payments, 'paymentStatus', fallback: 'pending');

    return RefreshIndicator(
      color: t.primary,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('Analytics', style: Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height: 12),
          if (_error != null) ...[
            HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
            const SizedBox(height: 10),
            HarvqButton(label: 'Retry', variant: HarvqButtonVariant.outline, onPressed: _load),
          ] else if (_loading) ...[
            const HarvqShimmerBox(height: 220, radius: 12),
            const SizedBox(height: 12),
            const HarvqShimmerBox(height: 180, radius: 12),
          ] else ...[
            HarvqCard(
              strongBorder: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Top Districts by DPC Count', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 16),
                  if (top.isEmpty)
                    Text('No centre data available.', style: TextStyle(color: t.muted))
                  else
                    SizedBox(
                      height: 210,
                      child: BarChart(
                        BarChartData(
                          gridData: const FlGridData(show: false),
                          borderData: FlBorderData(show: false),
                          titlesData: FlTitlesData(
                            topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                            rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                            leftTitles: AxisTitles(
                              sideTitles: SideTitles(
                                showTitles: true,
                                reservedSize: 32,
                                getTitlesWidget: (val, _) => Text(
                                  val.toInt().toString(),
                                  style: context.monoStyle(fontSize: 10, color: t.muted),
                                ),
                              ),
                            ),
                            bottomTitles: AxisTitles(
                              sideTitles: SideTitles(
                                showTitles: true,
                                reservedSize: 28,
                                getTitlesWidget: (val, _) {
                                  final i = val.toInt();
                                  if (i < 0 || i >= top.length) return const SizedBox.shrink();
                                  final name = top[i].key;
                                  return Padding(
                                    padding: const EdgeInsets.only(top: 6),
                                    child: Text(
                                      name.length > 6 ? name.substring(0, 6) : name,
                                      style: context.monoStyle(fontSize: 10, color: t.ink),
                                    ),
                                  );
                                },
                              ),
                            ),
                          ),
                          barGroups: top.asMap().entries.map((entry) {
                            return BarChartGroupData(
                              x: entry.key,
                              barRods: [
                                BarChartRodData(
                                  toY: entry.value.value.toDouble(),
                                  color: t.primary,
                                  width: 22,
                                  borderRadius: const BorderRadius.vertical(top: Radius.circular(5)),
                                ),
                              ],
                            );
                          }).toList(),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            _PieBreakdownCard(
              title: 'Complaints by Status',
              counts: complaintCounts,
              palette: [t.accent, t.primary, t.danger, t.muted],
            ),
            const SizedBox(height: 14),
            _PieBreakdownCard(
              title: 'Payment Requests by Status',
              counts: paymentCounts,
              palette: [t.primary, t.accentBright, t.success, t.muted],
            ),
          ],
        ],
      ),
    );
  }
}

class _PieBreakdownCard extends StatelessWidget {
  final String title;
  final Map<String, int> counts;
  final List<Color> palette;

  const _PieBreakdownCard({
    required this.title,
    required this.counts,
    required this.palette,
  });

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final entries = counts.entries.toList();

    return HarvqCard(
      strongBorder: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 12),
          if (entries.isEmpty)
            Text('No records yet.', style: TextStyle(color: t.muted, fontSize: 13))
          else
            Row(
              children: [
                SizedBox(
                  width: 120,
                  height: 120,
                  child: PieChart(
                    PieChartData(
                      sectionsSpace: 2,
                      centerSpaceRadius: 28,
                      sections: entries.asMap().entries.map((entry) {
                        final color = palette[entry.key % palette.length];
                        return PieChartSectionData(
                          color: color,
                          value: entry.value.value.toDouble(),
                          title: '${entry.value.value}',
                          radius: 34,
                          titleStyle: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: t.surface,
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: entries.asMap().entries.map((entry) {
                      final color = palette[entry.key % palette.length];
                      return Padding(
                        padding: const EdgeInsets.symmetric(vertical: 3),
                        child: Row(
                          children: [
                            Container(
                              width: 10,
                              height: 10,
                              decoration: BoxDecoration(
                                color: color,
                                borderRadius: BorderRadius.circular(2),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                entry.value.key.replaceAll('_', ' '),
                                style: const TextStyle(fontSize: 12),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            Text(
                              '${entry.value.value}',
                              style: context.monoStyle(fontSize: 12, fontWeight: FontWeight.w700),
                            ),
                          ],
                        ),
                      );
                    }).toList(),
                  ),
                ),
              ],
            ),
        ],
      ),
    );
  }
}
