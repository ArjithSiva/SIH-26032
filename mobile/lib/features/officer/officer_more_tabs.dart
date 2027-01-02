import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/offline/booking_state.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';

/// Officer "Today & Stock" tab (`GET /api/officer/today`, `/stock`, `POST /stock/dispatch`).
class OfficerTodayTab extends ConsumerStatefulWidget {
  const OfficerTodayTab({super.key});

  @override
  ConsumerState<OfficerTodayTab> createState() => _OfficerTodayTabState();
}

class _OfficerTodayTabState extends ConsumerState<OfficerTodayTab> {
  final _dispatchCtrl = TextEditingController();
  Map<String, dynamic>? _today;
  Map<String, dynamic>? _stock;
  bool _loading = true;
  bool _dispatching = false;
  String? _error;
  String? _notice;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _dispatchCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final dio = ref.read(apiClientProvider).dio;
      final res = await Future.wait([
        dio.get<dynamic>('/officer/today'),
        dio.get<dynamic>('/officer/stock'),
      ]);
      if (!mounted) return;
      setState(() {
        _today = res[0].data is Map ? Map<String, dynamic>.from(res[0].data as Map) : null;
        _stock = res[1].data is Map ? Map<String, dynamic>.from(res[1].data as Map) : null;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = ApiClient.messageFrom(e, fallback: 'Could not load today summary.');
      });
    }
  }

  Future<void> _dispatch() async {
    final bags = int.tryParse(_dispatchCtrl.text.trim());
    if (bags == null || bags < 1) {
      setState(() => _error = 'Enter a valid number of dispatched bags.');
      return;
    }
    setState(() {
      _dispatching = true;
      _error = null;
      _notice = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<dynamic>(
        '/officer/stock/dispatch',
        data: {'bags': bags},
      );
      _dispatchCtrl.clear();
      setState(() {
        _stock = res.data is Map ? Map<String, dynamic>.from(res.data as Map) : _stock;
        _notice = 'Recorded dispatch of $bags bags.';
      });
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e, fallback: 'Could not record dispatch.'));
    } finally {
      if (mounted) setState(() => _dispatching = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final counts = _today?['counts'] is Map
        ? Map<String, dynamic>.from(_today!['counts'] as Map)
        : <String, dynamic>{};

    return RefreshIndicator(
      color: t.primary,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('Today & Stock', style: Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height: 10),
          if (_error != null) ...[
            HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
            const SizedBox(height: 10),
          ],
          if (_notice != null) ...[
            HarvqBanner(message: _notice!, icon: LucideIcons.circleCheck, isInfo: true),
            const SizedBox(height: 10),
          ],
          if (_loading)
            const HarvqShimmerBox(height: 160, radius: 12)
          else ...[
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                _StatChip(label: 'Booked', value: '${counts['booked'] ?? 0}'),
                _StatChip(label: 'Arrived', value: '${counts['arrived'] ?? 0}'),
                _StatChip(label: 'Waiting', value: '${counts['waiting'] ?? 0}'),
                _StatChip(label: 'Done', value: '${counts['done'] ?? 0}'),
                _StatChip(label: 'Absent', value: '${counts['absent'] ?? 0}'),
              ],
            ),
            const SizedBox(height: 16),
            HarvqCard(
              strongBorder: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Storage Capacity', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 6),
                  Text(
                    'Used: ${_stock?['used'] ?? 0} / ${_stock?['capacity'] ?? 5000} bags',
                    style: context.monoStyle(fontSize: 15, fontWeight: FontWeight.w700, color: t.primary),
                  ),
                  const SizedBox(height: 12),
                  HarvqTextField(
                    label: 'Bags dispatched',
                    hint: 'e.g. 100',
                    controller: _dispatchCtrl,
                    keyboardType: TextInputType.number,
                    useMono: true,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                  ),
                  const SizedBox(height: 10),
                  HarvqButton(
                    label: 'Record Dispatch',
                    icon: LucideIcons.truck,
                    loading: _dispatching,
                    onPressed: _dispatch,
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _StatChip extends StatelessWidget {
  final String label;
  final String value;
  const _StatChip({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return SizedBox(
      width: 102,
      child: HarvqCard(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(value, style: context.monoStyle(fontSize: 20, fontWeight: FontWeight.w700, color: t.primary)),
            Text(label, style: Theme.of(context).textTheme.bodySmall),
          ],
        ),
      ),
    );
  }
}

/// Officer Walk-In token tab (`POST /api/officer/walk-in`).
class OfficerWalkInTab extends ConsumerStatefulWidget {
  const OfficerWalkInTab({super.key});

  @override
  ConsumerState<OfficerWalkInTab> createState() => _OfficerWalkInTabState();
}

class _OfficerWalkInTabState extends ConsumerState<OfficerWalkInTab> {
  final _nameCtrl = TextEditingController();
  final _mobileCtrl = TextEditingController();
  final _qtyCtrl = TextEditingController(text: '20');
  List<Map<String, dynamic>> _slots = [];
  List<String> _crops = [];
  String? _selectedSlotId;
  String? _selectedCrop;
  bool _loading = true;
  bool _submitting = false;
  String? _error;
  String? _success;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _mobileCtrl.dispose();
    _qtyCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.get<dynamic>('/officer/today');
      final data = res.data is Map ? res.data as Map : {};
      final slots = (data['slots'] is List ? data['slots'] as List : const [])
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .where((s) => s['isClosed'] != true)
          .toList();
      final crops = (data['crops'] is List ? data['crops'] as List : const [])
          .map((e) => e.toString())
          .toList();
      if (!mounted) return;
      setState(() {
        _slots = slots;
        _crops = crops;
        _selectedSlotId = slots.isNotEmpty ? slots.first['_id'].toString() : null;
        _selectedCrop = crops.isNotEmpty ? crops.first : null;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = ApiClient.messageFrom(e, fallback: 'Could not load walk-in slots.');
      });
    }
  }

  Future<void> _submit() async {
    if (_nameCtrl.text.trim().isEmpty || _mobileCtrl.text.trim().length != 10) {
      setState(() => _error = 'Enter farmer name and 10-digit mobile number.');
      return;
    }
    if (_selectedSlotId == null || _selectedCrop == null) {
      setState(() => _error = 'Select a slot and crop.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
      _success = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<dynamic>(
        '/officer/walk-in',
        data: {
          'name': _nameCtrl.text.trim(),
          'mobileNumber': _mobileCtrl.text.trim(),
          'crop': _selectedCrop,
          'quantity': double.tryParse(_qtyCtrl.text.trim()) ?? 1,
          'slotId': _selectedSlotId,
        },
      );
      _nameCtrl.clear();
      _mobileCtrl.clear();
      final tok = res.data is Map ? res.data['token']?.toString() : '';
      setState(() => _success = 'Walk-in token issued: $tok');
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e, fallback: 'Could not issue walk-in token.'));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text('Issue Walk-In Token', style: Theme.of(context).textTheme.headlineMedium),
        const SizedBox(height: 10),
        if (_error != null) ...[
          HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
          const SizedBox(height: 10),
        ],
        if (_success != null) ...[
          HarvqBanner(message: _success!, icon: LucideIcons.circleCheck, isInfo: true),
          const SizedBox(height: 10),
        ],
        if (_loading)
          const HarvqShimmerBox(height: 220, radius: 12)
        else
          HarvqCard(
            strongBorder: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                HarvqTextField(label: 'Farmer name', controller: _nameCtrl),
                const SizedBox(height: 10),
                HarvqTextField(
                  label: 'Mobile number',
                  controller: _mobileCtrl,
                  keyboardType: TextInputType.phone,
                  maxLength: 10,
                  useMono: true,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                ),
                const SizedBox(height: 10),
                HarvqTextField(
                  label: 'Quantity (bags)',
                  controller: _qtyCtrl,
                  keyboardType: TextInputType.number,
                  useMono: true,
                ),
                const SizedBox(height: 12),
                const Text('Crop', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: _crops.map((c) {
                    final active = _selectedCrop == c;
                    return HarvqCard(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                      color: active ? t.primary : t.surface,
                      strongBorder: active,
                      onTap: () => setState(() => _selectedCrop = c),
                      child: Text(
                        c,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: active ? t.surface : t.ink,
                        ),
                      ),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 12),
                const Text('Today Slot', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                const SizedBox(height: 6),
                ..._slots.map((s) {
                  final id = s['_id'].toString();
                  final active = _selectedSlotId == id;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: HarvqCard(
                      padding: const EdgeInsets.all(10),
                      color: active ? t.primaryLight : t.surface,
                      strongBorder: active,
                      onTap: () => setState(() => _selectedSlotId = id),
                      child: Text(
                        '${s['startTime']}–${s['endTime']}  (${s['bookedCount']}/${s['capacity']})',
                        style: context.monoStyle(fontSize: 12),
                      ),
                    ),
                  );
                }),
                const SizedBox(height: 14),
                HarvqButton(
                  label: 'Issue Token',
                  icon: LucideIcons.userPlus,
                  loading: _submitting,
                  onPressed: _submit,
                ),
              ],
            ),
          ),
      ],
    );
  }
}

/// Officer "More" tab: Closures, Day Sheet CSV share, Handover Notes, Sign Out.
class OfficerMoreTab extends ConsumerStatefulWidget {
  const OfficerMoreTab({super.key});

  @override
  ConsumerState<OfficerMoreTab> createState() => _OfficerMoreTabState();
}

class _OfficerMoreTabState extends ConsumerState<OfficerMoreTab> {
  final _noteCtrl = TextEditingController();
  List<Map<String, dynamic>> _notes = [];
  List<Map<String, dynamic>> _closures = [];
  String? _message;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final dio = ref.read(apiClientProvider).dio;
      final res = await Future.wait([
        dio.get<dynamic>('/officer/handover'),
        dio.get<dynamic>('/officer/closures'),
      ]);
      if (!mounted) return;
      setState(() {
        _notes = (res[0].data is List ? res[0].data as List : const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _closures = (res[1].data is List ? res[1].data as List : const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      });
    } catch (_) {}
  }

  Future<void> _addNote() async {
    final text = _noteCtrl.text.trim();
    if (text.isEmpty) return;
    try {
      await ref.read(apiClientProvider).dio.post<dynamic>(
        '/officer/handover',
        data: {'text': text},
      );
      _noteCtrl.clear();
      setState(() => _message = 'Handover note saved.');
      await _load();
    } catch (e) {
      setState(() => _message = ApiClient.messageFrom(e));
    }
  }

  Future<void> _shareDaySheet() async {
    final today = BookingState.todayIST();
    try {
      final res = await ref.read(apiClientProvider).dio.get<String>(
        '/officer/day-sheet',
        queryParameters: {'date': today, 'format': 'csv'},
      );
      await Share.share(res.data ?? '', subject: 'HarvQ Day Sheet $today');
    } catch (e) {
      setState(() => _message = ApiClient.messageFrom(e, fallback: 'Could not export day sheet.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text('Centre Tools', style: Theme.of(context).textTheme.headlineMedium),
        const SizedBox(height: 10),
        if (_message != null) ...[
          HarvqBanner(message: _message!, icon: LucideIcons.info, isInfo: true),
          const SizedBox(height: 10),
        ],
        HarvqButton(
          label: 'Share Today Day Sheet (CSV)',
          icon: LucideIcons.fileSpreadsheet,
          variant: HarvqButtonVariant.secondary,
          onPressed: _shareDaySheet,
        ),
        const SizedBox(height: 10),
        HarvqButton(
          label: 'Open Yard Kiosk Display',
          icon: LucideIcons.monitor,
          variant: HarvqButtonVariant.outline,
          onPressed: () {
            final code = ref
                    .read(authControllerProvider)
                    .session
                    ?.profile['centreCode']
                    ?.toString() ??
                'ARY-001';
            context.push('/kiosk/$code');
          },
        ),
        const SizedBox(height: 16),
        Text('Upcoming Closures (${_closures.length})', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 8),
        if (_closures.isEmpty)
          HarvqCard(child: Text('No upcoming closures.', style: TextStyle(color: t.muted, fontSize: 13)))
        else
          ..._closures.map((c) => Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: HarvqCard(
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          '${c['date']} — ${c['reason'] ?? ''}',
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
                        ),
                      ),
                      IconButton(
                        onPressed: () async {
                          try {
                            await ref.read(apiClientProvider).dio.delete<dynamic>('/officer/closures/${c['date']}');
                            await _load();
                          } catch (_) {}
                        },
                        icon: Icon(LucideIcons.trash2, size: 17, color: t.danger),
                      ),
                    ],
                  ),
                ),
              )),
        const SizedBox(height: 16),
        Text('Shift Handover Notes', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 8),
        HarvqTextField(label: 'Add handover note', controller: _noteCtrl),
        const SizedBox(height: 8),
        HarvqButton(label: 'Save Note', icon: LucideIcons.notebookPen, onPressed: _addNote),
        const SizedBox(height: 10),
        ..._notes.take(8).map((n) => Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: HarvqCard(
                padding: const EdgeInsets.all(12),
                child: Text((n['text'] ?? '').toString(), style: const TextStyle(fontSize: 13)),
              ),
            )),
        const SizedBox(height: 20),
        HarvqButton(
          label: 'Sign Out',
          icon: LucideIcons.logOut,
          variant: HarvqButtonVariant.outline,
          onPressed: () async {
            await ref.read(authControllerProvider.notifier).logout();
          },
        ),
      ],
    );
  }
}
