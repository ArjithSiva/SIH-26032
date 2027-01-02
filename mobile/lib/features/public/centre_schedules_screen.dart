import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';

/// Filterable list of all 873 TNCSC DPCs with preferred centres shown first.
class CentreSchedulesScreen extends ConsumerStatefulWidget {
  const CentreSchedulesScreen({super.key});

  @override
  ConsumerState<CentreSchedulesScreen> createState() =>
      _CentreSchedulesScreenState();
}

class _CentreSchedulesScreenState extends ConsumerState<CentreSchedulesScreen> {
  final _searchCtrl = TextEditingController();
  List<Map<String, dynamic>> _centres = [];
  List<String> _districts = [];
  String? _selectedDistrict;
  String _query = '';
  bool _loading = true;
  bool _savingPref = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final dio = ref.read(apiClientProvider).dio;
      final results = await Future.wait([
        dio.get<dynamic>(
          '/centres',
          queryParameters: {
            if (_selectedDistrict != null) 'district': _selectedDistrict,
          },
        ),
        dio.get<dynamic>('/centres/districts'),
      ]);
      final rawCentres =
          results[0].data is List ? results[0].data as List : const [];
      final rawDistricts =
          results[1].data is List ? results[1].data as List : const [];
      if (!mounted) return;
      setState(() {
        _centres = rawCentres
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _districts = rawDistricts.map((e) => e.toString()).toList()..sort();
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error =
            ApiClient.messageFrom(e, fallback: 'Could not load centre schedules.');
      });
    }
  }

  Set<String> _preferredIds() {
    final raw =
        ref.read(authControllerProvider).session?.profile['preferredCentres'];
    if (raw is! List) return {};
    return raw
        .map((e) => e is Map ? (e['_id'] ?? e['id'] ?? '').toString() : e.toString())
        .where((id) => id.isNotEmpty)
        .toSet();
  }

  Future<void> _togglePreferred(String centreId) async {
    final auth = ref.read(authControllerProvider);
    final farmerId = auth.session?.userId;
    if (farmerId == null || _savingPref) return;

    final next = _preferredIds();
    if (next.contains(centreId)) {
      next.remove(centreId);
    } else {
      next.add(centreId);
    }

    setState(() => _savingPref = true);
    try {
      final res = await ref.read(apiClientProvider).dio.put<dynamic>(
        '/farmers/$farmerId/preferred-centres',
        data: {'centreIds': next.toList()},
      );
      if (res.data is Map) {
        await ref
            .read(authControllerProvider.notifier)
            .updateProfile(Map<String, dynamic>.from(res.data as Map));
      } else {
        await ref.read(authControllerProvider.notifier).updateProfile({
          'preferredCentres': next.toList(),
        });
      }
      if (mounted) setState(() {});
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = ApiClient.messageFrom(
            e,
            fallback: 'Could not update preferred centres.',
          );
        });
      }
    } finally {
      if (mounted) setState(() => _savingPref = false);
    }
  }

  Future<void> _pickDistrictSheet() async {
    final t = context.tokens;
    final picked = await showModalBottomSheet<String?>(
      context: context,
      isScrollControlled: true,
      backgroundColor: t.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(t.radiusLg)),
        side: BorderSide(color: t.borderStrong, width: 1),
      ),
      builder: (ctx) => SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(ctx).height * 0.65,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Filter by District',
                        style: Theme.of(ctx).textTheme.titleLarge,
                      ),
                    ),
                    TextButton(
                      onPressed: () => Navigator.of(ctx).pop(''),
                      child: Text('All', style: TextStyle(color: t.primary)),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Expanded(
                  child: ListView.separated(
                    itemCount: _districts.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 6),
                    itemBuilder: (_, idx) {
                      final d = _districts[idx];
                      final active = d == _selectedDistrict;
                      return HarvqCard(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                        color: active ? t.primaryLight : t.surface,
                        strongBorder: active,
                        onTap: () => Navigator.of(ctx).pop(d),
                        child: Text(
                          d,
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    if (picked != null) {
      setState(() => _selectedDistrict = picked.isEmpty ? null : picked);
      await _loadData();
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final preferred = _preferredIds();
    final isFarmer = ref.watch(authControllerProvider).session?.role.name == 'farmer';

    final filtered = _centres.where((c) {
      if (_query.isEmpty) return true;
      final q = _query.toLowerCase();
      final name = (c['name'] ?? '').toString().toLowerCase();
      final code = (c['centreCode'] ?? c['code'] ?? '').toString().toLowerCase();
      final dist = (c['district'] ?? '').toString().toLowerCase();
      final taluk = (c['taluk'] ?? '').toString().toLowerCase();
      return name.contains(q) || code.contains(q) || dist.contains(q) || taluk.contains(q);
    }).toList();

    // Sort preferred centres first
    filtered.sort((a, b) {
      final aPref = preferred.contains((a['_id'] ?? '').toString()) ? 0 : 1;
      final bPref = preferred.contains((b['_id'] ?? '').toString()) ? 0 : 1;
      if (aPref != bPref) return aPref.compareTo(bPref);
      return (a['name'] ?? '').toString().compareTo((b['name'] ?? '').toString());
    });

    return Scaffold(
      appBar: AppBar(
        title: Text(i18n.tx('Centre Schedules')),
        actions: [
          IconButton(
            onPressed: () => context.push('/centres/map'),
            tooltip: i18n.tx('Open DPC Map'),
            icon: Icon(LucideIcons.map, size: 19, color: t.ink),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: HarvqButton(
                          label: _selectedDistrict ?? i18n.tx('All districts'),
                          icon: LucideIcons.mapPin,
                          variant: HarvqButtonVariant.outline,
                          onPressed: _pickDistrictSheet,
                        ),
                      ),
                      const SizedBox(width: 8),
                      HarvqButton(
                        label: i18n.tx('Map'),
                        icon: LucideIcons.map,
                        fullWidth: false,
                        variant: HarvqButtonVariant.secondary,
                        onPressed: () => context.push('/centres/map'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  HarvqTextField(
                    label: i18n.tx('Search centres'),
                    hint: 'Name, code, taluk, or district',
                    controller: _searchCtrl,
                    prefixIcon: LucideIcons.search,
                    onChanged: (v) => setState(() => _query = v.trim()),
                  ),
                ],
              ),
            ),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
                child: HarvqBanner(
                  message: _error!,
                  icon: LucideIcons.circleAlert,
                  isError: true,
                ),
              ),
            Expanded(
              child: _loading
                  ? ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: 5,
                      separatorBuilder: (_, _) => const SizedBox(height: 10),
                      itemBuilder: (_, _) =>
                          const HarvqShimmerBox(height: 86, radius: 10),
                    )
                  : filtered.isEmpty
                      ? Center(
                          child: Text(
                            i18n.tx('No centres match your filter.'),
                            style: TextStyle(color: t.muted),
                          ),
                        )
                      : RefreshIndicator(
                          color: t.primary,
                          onRefresh: _loadData,
                          child: ListView.separated(
                            padding: const EdgeInsets.all(16),
                            itemCount: filtered.length > 120 ? 120 : filtered.length,
                            separatorBuilder: (_, _) => const SizedBox(height: 10),
                            itemBuilder: (_, idx) {
                              final c = filtered[idx];
                              final id = (c['_id'] ?? '').toString();
                              final isPref = preferred.contains(id);
                              final code = (c['centreCode'] ?? c['code'] ?? 'DPC').toString();
                              final crops = c['acceptedCrops'] is List
                                  ? (c['acceptedCrops'] as List).join(', ')
                                  : 'Paddy';
                              final open = c['openTime'] ?? c['startTime'] ?? '09:00';
                              final close = c['closeTime'] ?? c['endTime'] ?? '17:00';

                              return HarvqCard(
                                color: isPref ? t.primaryLight : t.surface,
                                strongBorder: isPref,
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        HarvqBadge(
                                          label: code,
                                          background: isPref ? t.surface : t.primaryLight,
                                        ),
                                        if (isPref) ...[
                                          const SizedBox(width: 6),
                                          HarvqBadge(
                                            label: i18n.tx('Preferred'),
                                            background: t.surface,
                                            icon: LucideIcons.bookmarkCheck,
                                          ),
                                        ],
                                        const Spacer(),
                                        if (isFarmer && id.isNotEmpty)
                                          IconButton(
                                            onPressed: _savingPref
                                                ? null
                                                : () => _togglePreferred(id),
                                            tooltip: isPref
                                                ? i18n.tx('Remove preferred')
                                                : i18n.tx('Save preferred'),
                                            icon: Icon(
                                              isPref
                                                  ? LucideIcons.bookmarkCheck
                                                  : LucideIcons.bookmark,
                                              size: 19,
                                              color: isPref ? t.primary : t.muted,
                                            ),
                                          ),
                                      ],
                                    ),
                                    const SizedBox(height: 6),
                                    Text(
                                      (c['name'] ?? 'TNCSC DPC').toString(),
                                      style: const TextStyle(
                                        fontSize: 15,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    const SizedBox(height: 3),
                                    Text(
                                      '${c['taluk'] ?? ''}, ${c['district'] ?? ''}',
                                      style: Theme.of(context).textTheme.bodySmall,
                                    ),
                                    const SizedBox(height: 6),
                                    Text(
                                      'Hours: $open–$close · Crops: $crops',
                                      style: context.monoStyle(
                                        fontSize: 11,
                                        color: t.muted,
                                      ),
                                    ),
                                  ],
                                ),
                              );
                            },
                          ),
                        ),
            ),
          ],
        ),
      ),
    );
  }
}
