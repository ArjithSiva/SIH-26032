import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api/api_client.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import '../notifications/push_opt_in_banner.dart';
import 'admin_analytics_tab.dart';
import 'admin_complaints_tab.dart';
import 'admin_more_tabs.dart';

class AdminShellScreen extends ConsumerStatefulWidget {
  const AdminShellScreen({super.key});

  @override
  ConsumerState<AdminShellScreen> createState() => _AdminShellScreenState();
}

class _AdminShellScreenState extends ConsumerState<AdminShellScreen> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final navItems = [
      (icon: LucideIcons.layoutDashboard, label: 'Overview'),
      (icon: LucideIcons.messageSquareWarning, label: 'Complaints'),
      (icon: LucideIcons.chartColumn, label: 'Analytics'),
      (icon: LucideIcons.warehouse, label: 'Centres'),
      (icon: LucideIcons.settings, label: 'More'),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            const HarvqLogo(size: 32),
            const SizedBox(width: 10),
            Text('HarvQ · State Admin', style: Theme.of(context).textTheme.titleMedium),
          ],
        ),
      ),
      body: switch (_tab) {
        0 => const _AdminOverviewTab(),
        1 => const AdminComplaintsTab(),
        2 => const AdminAnalyticsTab(),
        3 => const AdminCentresTab(),
        _ => const AdminMoreTab(),
      },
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
                final active = i == _tab;
                return Expanded(
                  child: InkWell(
                    onTap: () => setState(() => _tab = i),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: active ? t.primaryLight : Colors.transparent,
                            borderRadius: BorderRadius.circular(t.radiusSm),
                          ),
                          child: Icon(item.icon, size: 19, color: active ? t.primary : t.muted),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          item.label,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 10,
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

class _AdminOverviewTab extends ConsumerStatefulWidget {
  const _AdminOverviewTab();

  @override
  ConsumerState<_AdminOverviewTab> createState() => _AdminOverviewTabState();
}

class _AdminOverviewTabState extends ConsumerState<_AdminOverviewTab> {
  Map<String, dynamic>? _stats;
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
      final res = await ref.read(apiClientProvider).dio.get<dynamic>('/admin/stats-overview');
      if (!mounted) return;
      setState(() {
        _stats = res.data is Map ? Map<String, dynamic>.from(res.data as Map) : {};
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = ApiClient.messageFrom(e, fallback: 'Could not load overview stats.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return RefreshIndicator(
      color: t.primary,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const PushOptInBanner(),
          Text('Statewide Overview', style: Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height: 12),
          if (_error != null) ...[
            HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
            const SizedBox(height: 10),
            HarvqButton(label: 'Retry', variant: HarvqButtonVariant.outline, onPressed: _load),
          ] else if (_loading)
            const HarvqShimmerBox(height: 160, radius: 12)
          else ...[
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 1.5,
              children: [
                _KpiCard('Centres', '${_stats?['totalCentres'] ?? _stats?['centres'] ?? '-'}'),
                _KpiCard('Bookings', '${_stats?['totalBookings'] ?? _stats?['bookings'] ?? '-'}'),
                _KpiCard('Farmers', '${_stats?['totalFarmers'] ?? _stats?['farmers'] ?? '-'}'),
                _KpiCard('Open Complaints', '${_stats?['openComplaints'] ?? _stats?['complaints'] ?? '-'}'),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _KpiCard extends StatelessWidget {
  final String label;
  final String value;
  const _KpiCard(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return HarvqCard(
      strongBorder: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            value,
            style: context.monoStyle(fontSize: 26, fontWeight: FontWeight.w700, color: t.primary),
          ),
          const SizedBox(height: 4),
          Text(label, style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );
  }
}
