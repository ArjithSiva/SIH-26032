import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';

/// Admin Centres tab (searchable across all 873 DPCs, capped rendering for 60fps).
class AdminCentresTab extends ConsumerStatefulWidget {
  const AdminCentresTab({super.key});

  @override
  ConsumerState<AdminCentresTab> createState() => _AdminCentresTabState();
}

class _AdminCentresTabState extends ConsumerState<AdminCentresTab> {
  final _searchCtrl = TextEditingController();
  List<Map<String, dynamic>> _centres = [];
  String _query = '';
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.get<dynamic>('/centres');
      final list = res.data is List ? res.data as List : const [];
      if (!mounted) return;
      setState(() {
        _centres = list.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = ApiClient.messageFrom(e, fallback: 'Could not load centres.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final q = _query.trim().toLowerCase();
    final filtered = _centres.where((c) {
      if (q.isEmpty) return true;
      return (c['name'] ?? '').toString().toLowerCase().contains(q) ||
          (c['district'] ?? '').toString().toLowerCase().contains(q) ||
          (c['centreCode'] ?? c['code'] ?? '').toString().toLowerCase().contains(q);
    }).toList();

    return RefreshIndicator(
      color: t.primary,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('Centres (${filtered.length})', style: Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height: 10),
          HarvqTextField(
            label: 'Search DPCs',
            hint: 'Name, code, or district',
            controller: _searchCtrl,
            prefixIcon: LucideIcons.search,
            onChanged: (v) => setState(() => _query = v),
          ),
          const SizedBox(height: 12),
          if (_error != null)
            HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true)
          else if (_loading)
            const HarvqShimmerBox(height: 160, radius: 10)
          else
            ...filtered.take(80).map((c) => Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: HarvqCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            HarvqBadge(label: (c['centreCode'] ?? c['code'] ?? 'DPC').toString()),
                            const Spacer(),
                            Text(
                              'Cap: ${c['inventoryCapacity'] ?? 5000} bags',
                              style: context.monoStyle(fontSize: 11, color: t.muted),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text((c['name'] ?? 'DPC').toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                        Text('${c['taluk'] ?? ''}, ${c['district'] ?? ''}', style: Theme.of(context).textTheme.bodySmall),
                      ],
                    ),
                  ),
                )),
        ],
      ),
    );
  }
}

/// Admin More tab: Payments, Crop Rates, Staff, Announcements, Audit, Exports, System, Sign Out.
class AdminMoreTab extends ConsumerStatefulWidget {
  const AdminMoreTab({super.key});

  @override
  ConsumerState<AdminMoreTab> createState() => _AdminMoreTabState();
}

class _AdminMoreTabState extends ConsumerState<AdminMoreTab> {
  final _announceTitleCtrl = TextEditingController();
  final _announceBodyCtrl = TextEditingController();
  String? _message;
  bool _busy = false;

  @override
  void dispose() {
    _announceTitleCtrl.dispose();
    _announceBodyCtrl.dispose();
    super.dispose();
  }

  Future<void> _exportCsv(String type) async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.get<String>('/admin/export/$type');
      await Share.share(res.data ?? '', subject: 'HarvQ $type export');
    } catch (e) {
      setState(() => _message = ApiClient.messageFrom(e, fallback: 'Export failed.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _openPaymentsSheet() async {
    final dio = ref.read(apiClientProvider).dio;
    try {
      final res = await dio.get<dynamic>('/payments/requests');
      final rows = (res.data is List ? res.data as List : const [])
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
      if (!mounted) return;
      await showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        backgroundColor: context.tokens.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(context.tokens.radiusLg)),
          side: BorderSide(color: context.tokens.borderStrong, width: 1),
        ),
        builder: (ctx) => SafeArea(
          child: SizedBox(
            height: MediaQuery.sizeOf(ctx).height * 0.65,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text('Payment Requests (${rows.length})', style: Theme.of(ctx).textTheme.titleLarge),
                const SizedBox(height: 10),
                if (rows.isEmpty)
                  Text('No payment requests.', style: TextStyle(color: ctx.tokens.muted))
                else
                  ...rows.map((r) {
                    final id = (r['_id'] ?? '').toString();
                    final status = (r['paymentStatus'] ?? 'pending').toString();
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: HarvqCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text((r['token'] ?? '').toString(), style: ctx.monoStyle(fontWeight: FontWeight.w700)),
                            Text('Status: $status · ₹${r['estimatedValue'] ?? '-'}', style: Theme.of(ctx).textTheme.bodySmall),
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 8,
                              children: [
                                if (status == 'requested' || status == 'pending')
                                  HarvqButton(
                                    label: 'Process',
                                    fullWidth: false,
                                    variant: HarvqButtonVariant.secondary,
                                    onPressed: () async {
                                      await dio.post<dynamic>('/payments/$id/process');
                                      if (ctx.mounted) Navigator.of(ctx).pop();
                                    },
                                  ),
                                if (status == 'processing')
                                  HarvqButton(
                                    label: 'Complete',
                                    fullWidth: false,
                                    onPressed: () async {
                                      await dio.post<dynamic>('/payments/$id/complete');
                                      if (ctx.mounted) Navigator.of(ctx).pop();
                                    },
                                  ),
                              ],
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
    } catch (e) {
      setState(() => _message = ApiClient.messageFrom(e));
    }
  }

  Future<void> _openSystemSheet() async {
    final dio = ref.read(apiClientProvider).dio;
    try {
      final res = await dio.get<dynamic>('/system/health');
      final data = res.data is Map ? Map<String, dynamic>.from(res.data as Map) : {};
      if (!mounted) return;
      await showModalBottomSheet<void>(
        context: context,
        backgroundColor: context.tokens.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(context.tokens.radiusLg)),
          side: BorderSide(color: context.tokens.borderStrong, width: 1),
        ),
        builder: (ctx) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('System Health', style: Theme.of(ctx).textTheme.titleLarge),
                const SizedBox(height: 10),
                _HealthRow('Database', data['database'] == true),
                _HealthRow('Cloudinary', data['cloudinary'] == true),
                _HealthRow('Redis', data['redis'] == true),
                _HealthRow('Bhashini', data['bhashini'] == true),
                _HealthRow('Email', data['email'] == true),
                _HealthRow('Cron Secret', data['cron'] == true),
                const SizedBox(height: 12),
                HarvqButton(
                  label: 'Refresh AI Models',
                  variant: HarvqButtonVariant.secondary,
                  onPressed: () async {
                    await dio.post<dynamic>('/system/ai-models/refresh');
                    if (ctx.mounted) Navigator.of(ctx).pop();
                    if (mounted) setState(() => _message = 'AI models refreshed.');
                  },
                ),
              ],
            ),
          ),
        ),
      );
    } catch (e) {
      setState(() => _message = ApiClient.messageFrom(e));
    }
  }

  Future<void> _postAnnouncement() async {
    final title = _announceTitleCtrl.text.trim();
    final body = _announceBodyCtrl.text.trim();
    if (title.isEmpty || body.isEmpty) {
      setState(() => _message = 'Enter announcement title and message.');
      return;
    }
    try {
      await ref.read(apiClientProvider).dio.post<dynamic>(
        '/announcements',
        data: {'title': title, 'body': body, 'audience': 'all'},
      );
      _announceTitleCtrl.clear();
      _announceBodyCtrl.clear();
      setState(() => _message = 'Announcement published.');
    } catch (e) {
      setState(() => _message = ApiClient.messageFrom(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text('Admin Tools', style: Theme.of(context).textTheme.headlineMedium),
        const SizedBox(height: 10),
        if (_message != null) ...[
          HarvqBanner(message: _message!, icon: LucideIcons.info, isInfo: true),
          const SizedBox(height: 10),
        ],
        HarvqButton(
          label: 'Payment Requests Queue',
          icon: LucideIcons.indianRupee,
          onPressed: _openPaymentsSheet,
        ),
        const SizedBox(height: 10),
        HarvqButton(
          label: 'System Health & AI Models',
          icon: LucideIcons.activity,
          variant: HarvqButtonVariant.secondary,
          onPressed: _openSystemSheet,
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: HarvqButton(
                label: 'Export Bookings',
                icon: LucideIcons.fileSpreadsheet,
                loading: _busy,
                variant: HarvqButtonVariant.outline,
                onPressed: () => _exportCsv('bookings'),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: HarvqButton(
                label: 'Export Centres',
                icon: LucideIcons.fileSpreadsheet,
                loading: _busy,
                variant: HarvqButtonVariant.outline,
                onPressed: () => _exportCsv('centres'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        HarvqCard(
          strongBorder: true,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Publish Announcement', style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 10),
              HarvqTextField(label: 'Title', controller: _announceTitleCtrl),
              const SizedBox(height: 8),
              HarvqTextField(label: 'Message', controller: _announceBodyCtrl),
              const SizedBox(height: 10),
              HarvqButton(label: 'Publish', icon: LucideIcons.megaphone, onPressed: _postAnnouncement),
            ],
          ),
        ),
        const SizedBox(height: 20),
        HarvqButton(
          label: 'Sign Out',
          icon: LucideIcons.logOut,
          variant: HarvqButtonVariant.outline,
          onPressed: () async {
            await ref.read(authControllerProvider.notifier).logout();
          },
        ),
        const SizedBox(height: 12),
        Center(
          child: Text('HarvQ Admin Portal', style: context.monoStyle(fontSize: 11, color: t.muted)),
        ),
      ],
    );
  }
}

class _HealthRow extends StatelessWidget {
  final String label;
  final bool ok;
  const _HealthRow(this.label, this.ok);

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Expanded(child: Text(label, style: const TextStyle(fontSize: 14))),
          HarvqBadge(
            label: ok ? 'OK' : 'OFF',
            background: ok ? t.successLight : t.surfaceAlt,
            foreground: ok ? t.success : t.muted,
          ),
        ],
      ),
    );
  }
}
