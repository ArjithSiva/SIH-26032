import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api/api_client.dart';
import '../../core/config/app_config.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import 'admin_logic.dart';

/// Admin Complaints review & resolution tab (`/api/complaints`),
/// including photo/PDF attachment viewing.
class AdminComplaintsTab extends ConsumerStatefulWidget {
  const AdminComplaintsTab({super.key});

  @override
  ConsumerState<AdminComplaintsTab> createState() => _AdminComplaintsTabState();
}

class _AdminComplaintsTabState extends ConsumerState<AdminComplaintsTab> {
  final _searchCtrl = TextEditingController();
  List<Map<String, dynamic>> _items = [];
  String _status = 'all';
  String _query = '';
  bool _loading = true;
  String? _busyId;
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
      final res = await ref.read(apiClientProvider).dio.get<dynamic>('/complaints');
      final list = res.data is List ? res.data as List : const [];
      if (!mounted) return;
      setState(() {
        _items = list
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = ApiClient.messageFrom(e, fallback: 'Could not load complaints.');
      });
    }
  }

  Future<void> _updateStatus(String id, String nextStatus) async {
    setState(() {
      _busyId = id;
      _error = null;
    });
    try {
      await ref.read(apiClientProvider).dio.put<dynamic>(
        '/complaints/$id',
        data: {'status': nextStatus},
      );
      await _load();
    } catch (e) {
      if (mounted) {
        setState(() => _error = ApiClient.messageFrom(e, fallback: 'Could not update complaint.'));
      }
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  String _fullAttachmentUrl(dynamic att) {
    final raw = att is Map ? (att['url'] ?? att['path'] ?? '').toString() : att.toString();
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    final origin = AppConfig.apiBaseUrl.replaceAll(RegExp(r'/api/?$'), '');
    return raw.startsWith('/') ? '$origin$raw' : '$origin/$raw';
  }

  void _openAttachment(String url) {
    final lower = url.toLowerCase();
    if (lower.endsWith('.pdf')) {
      launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      return;
    }
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: ctx.tokens.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ctx.tokens.radiusMd),
          side: BorderSide(color: ctx.tokens.borderStrong, width: 1),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.vertical(top: Radius.circular(ctx.tokens.radiusMd)),
              child: Image.network(
                url,
                fit: BoxFit.contain,
                errorBuilder: (_, _, _) => const Padding(
                  padding: EdgeInsets.all(24),
                  child: Text('Could not load image preview.'),
                ),
              ),
            ),
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('Close'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final filtered = AdminLogic.filterComplaints(_items, status: _status, query: _query);

    return RefreshIndicator(
      color: t.primary,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('Complaints (${filtered.length})', style: Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height: 10),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: AdminLogic.complaintStatuses.map((s) {
                final active = _status == s;
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: HarvqCard(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    color: active ? t.primary : t.surface,
                    strongBorder: active,
                    onTap: () => setState(() => _status = s),
                    child: Text(
                      s == 'all' ? 'All' : AdminLogic.complaintStatusLabel(s),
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
          const SizedBox(height: 10),
          HarvqTextField(
            label: 'Search complaints',
            hint: 'Category, message, or centre',
            controller: _searchCtrl,
            prefixIcon: LucideIcons.search,
            onChanged: (v) => setState(() => _query = v),
          ),
          const SizedBox(height: 12),
          if (_error != null) ...[
            HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
            const SizedBox(height: 10),
            HarvqButton(label: 'Retry', variant: HarvqButtonVariant.outline, onPressed: _load),
          ] else if (_loading)
            Column(
              children: List.generate(
                3,
                (_) => const Padding(
                  padding: EdgeInsets.only(bottom: 10),
                  child: HarvqShimmerBox(height: 112, radius: 10),
                ),
              ),
            )
          else if (filtered.isEmpty)
            HarvqCard(
              child: Text('No complaints match this filter.', style: TextStyle(color: t.muted)),
            )
          else
            ...filtered.map((c) {
              final id = (c['_id'] ?? '').toString();
              final status = (c['status'] ?? 'open').toString();
              final attachments = c['attachments'] is List ? c['attachments'] as List : const [];
              final centreName = c['centre'] is Map
                  ? (c['centre']['name'] ?? 'TNCSC DPC').toString()
                  : 'TNCSC DPC';
              final busy = _busyId == id;

              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: HarvqCard(
                  strongBorder: status == 'open',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          HarvqBadge(
                            label: AdminLogic.complaintStatusLabel(status),
                            background: status == 'resolved' ? t.successLight : t.accentLight,
                            foreground: status == 'resolved' ? t.success : t.accent,
                          ),
                          const Spacer(),
                          Text((c['category'] ?? '').toString(), style: Theme.of(context).textTheme.bodySmall),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(centreName, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                      const SizedBox(height: 4),
                      Text((c['message'] ?? '').toString(), style: const TextStyle(fontSize: 13, height: 1.4)),
                      if (attachments.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: attachments.asMap().entries.map((entry) {
                            final url = _fullAttachmentUrl(entry.value);
                            return HarvqButton(
                              label: 'Photo ${entry.key + 1}',
                              icon: LucideIcons.image,
                              fullWidth: false,
                              variant: HarvqButtonVariant.outline,
                              onPressed: () => _openAttachment(url),
                            );
                          }).toList(),
                        ),
                      ],
                      if (status != 'resolved') ...[
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          children: [
                            if (status == 'open')
                              HarvqButton(
                                label: 'Mark In Review',
                                fullWidth: false,
                                loading: busy,
                                variant: HarvqButtonVariant.outline,
                                onPressed: () => _updateStatus(id, 'in_review'),
                              ),
                            HarvqButton(
                              label: 'Resolve',
                              icon: LucideIcons.circleCheck,
                              fullWidth: false,
                              loading: busy,
                              onPressed: () => _updateStatus(id, 'resolved'),
                            ),
                          ],
                        ),
                      ],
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
