import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api/api_client.dart';
import '../../core/api/etag_poller.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/offline/booking_state.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import '../calls/call_controller.dart';
import '../calls/call_models.dart';
import '../notifications/push_opt_in_banner.dart';
import 'officer_more_tabs.dart';
import 'officer_qr_scanner_screen.dart';
import 'officer_queue_logic.dart';

class OfficerShellScreen extends ConsumerStatefulWidget {
  const OfficerShellScreen({super.key});

  @override
  ConsumerState<OfficerShellScreen> createState() => _OfficerShellScreenState();
}

class _OfficerShellScreenState extends ConsumerState<OfficerShellScreen> {
  int _tab = 0;
  List<Map<String, dynamic>> _bookings = [];
  bool _loading = true;
  String? _error;
  String? _notice;
  String? _busyId;
  EtagPoller? _poller;
  final String _today = BookingState.todayIST();

  String? get _centreId =>
      ref.read(authControllerProvider).session?.profile['centreId']?.toString();

  @override
  void initState() {
    super.initState();
    _initQueuePoller();
  }

  void _initQueuePoller() {
    final cid = _centreId;
    if (cid == null || cid.isEmpty) {
      setState(() {
        _loading = false;
        _error = 'Centre ID missing from session. Please sign in again.';
      });
      return;
    }

    _poller = EtagPoller(
      dio: ref.read(apiClientProvider).dio,
      path: '/queue/centre/$cid/live',
      queryParameters: {'date': _today},
      interval: const Duration(seconds: 7),
      onData: (data) {
        if (!mounted) return;
        final list = data is Map && data['bookings'] is List
            ? data['bookings'] as List
            : (data is List ? data : const []);
        setState(() {
          _bookings = list
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
          _loading = false;
          _error = null;
        });
      },
      onError: (err) {
        if (!mounted) return;
        if (_bookings.isEmpty) {
          setState(() {
            _loading = false;
            _error = ApiClient.messageFrom(
              err,
              fallback: 'Could not load centre queue.',
            );
          });
        }
      },
    )..start();
  }

  @override
  void dispose() {
    _poller?.stop();
    super.dispose();
  }

  Future<void> _runAction(
    String bookingId,
    Future<void> Function() action,
    String successMessage,
  ) async {
    setState(() {
      _busyId = bookingId;
      _error = null;
      _notice = null;
    });
    try {
      await action();
      await _poller?.refreshNow();
      if (mounted) setState(() => _notice = successMessage);
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = ApiClient.messageFrom(e, fallback: 'Action failed.');
        });
      }
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  Future<void> _openQuantitySheet(Map<String, dynamic> b) async {
    final cropCtrl = TextEditingController(text: (b['crop'] ?? '').toString());
    final qtyCtrl = TextEditingController(
      text: (b['quantity'] ?? b['plannedQuantity'] ?? '').toString(),
    );
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: context.tokens.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(context.tokens.radiusLg),
        ),
        side: BorderSide(color: context.tokens.borderStrong, width: 1),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: EdgeInsets.only(
            left: 16,
            right: 16,
            top: 16,
            bottom: MediaQuery.viewInsetsOf(ctx).bottom + 16,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Record Weighed Quantity', style: Theme.of(ctx).textTheme.titleLarge),
              const SizedBox(height: 12),
              HarvqTextField(label: 'Crop', controller: cropCtrl),
              const SizedBox(height: 10),
              HarvqTextField(
                label: 'Quantity',
                controller: qtyCtrl,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                useMono: true,
              ),
              const SizedBox(height: 14),
              HarvqButton(
                label: 'Save Quantity',
                icon: LucideIcons.scale,
                onPressed: () => Navigator.of(ctx).pop(true),
              ),
            ],
          ),
        ),
      ),
    );
    if (ok == true) {
      final qty = double.tryParse(qtyCtrl.text.trim());
      if (qty != null && qty > 0 && cropCtrl.text.trim().isNotEmpty) {
        final id = b['_id'].toString();
        await _runAction(
          id,
          () => ref.read(apiClientProvider).dio.post<dynamic>(
            '/procurement/$id/quantity',
            data: {'crop': cropCtrl.text.trim(), 'quantity': qty},
          ),
          'Recorded $qty for ${b['token']}.',
        );
      }
    }
    cropCtrl.dispose();
    qtyCtrl.dispose();
  }

  Future<void> _markNoShows() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: ctx.tokens.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ctx.tokens.radiusMd),
          side: BorderSide(color: ctx.tokens.borderStrong, width: 1),
        ),
        title: const Text('Mark ended-slot no-shows?'),
        content: const Text(
          'Farmers who never checked in for slots that have already ended today will be marked absent and their slot capacity released.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: Text('Cancel', style: TextStyle(color: ctx.tokens.muted)),
          ),
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text('Mark absent', style: TextStyle(color: ctx.tokens.danger)),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      final res = await ref.read(apiClientProvider).dio.post<dynamic>(
        '/officer/no-shows',
        data: {'date': _today},
      );
      final marked = res.data is Map ? res.data['marked'] : 0;
      await _poller?.refreshNow();
      if (mounted) setState(() => _notice = 'Marked $marked no-show(s).');
    } catch (e) {
      if (mounted) setState(() => _error = ApiClient.messageFrom(e));
    }
  }

  void _openScanner() {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => OfficerQrScannerScreen(
          currentQueue: _bookings,
          onCheckedIn: () async => _poller?.refreshNow(),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final auth = ref.watch(authControllerProvider);
    final callsEnabled = ref.watch(callsEnabledProvider).valueOrNull ?? false;
    final activeCall = ref.watch(callControllerProvider);

    final navItems = [
      (icon: LucideIcons.listOrdered, label: 'Queue'),
      (icon: LucideIcons.layoutDashboard, label: 'Today'),
      (icon: LucideIcons.userPlus, label: 'Walk-In'),
      (icon: LucideIcons.settings, label: 'More'),
    ];

    final centreName =
        (auth.session?.profile['centreName'] ?? 'Officer Portal').toString();

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            const HarvqLogo(size: 32),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                centreName,
                style: Theme.of(context).textTheme.titleMedium,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: _openScanner,
            tooltip: 'Scan QR Pass',
            icon: Icon(LucideIcons.scanLine, size: 20, color: t.primary),
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: switch (_tab) {
        0 => RefreshIndicator(
            color: t.primary,
            onRefresh: () async => _poller?.refreshNow(),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                const PushOptInBanner(),
                Row(
                  children: [
                    Expanded(
                      child: HarvqButton(
                        label: 'Scan QR Pass',
                        icon: LucideIcons.scanLine,
                        onPressed: _openScanner,
                      ),
                    ),
                    const SizedBox(width: 8),
                    HarvqButton(
                      label: 'No-Shows',
                      icon: LucideIcons.userX,
                      fullWidth: false,
                      variant: HarvqButtonVariant.outline,
                      onPressed: _markNoShows,
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (_error != null) ...[
                  HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
                  const SizedBox(height: 10),
                  HarvqButton(
                    label: 'Retry',
                    variant: HarvqButtonVariant.outline,
                    onPressed: () => _poller?.refreshNow(),
                  ),
                  const SizedBox(height: 10),
                ],
                if (_notice != null) ...[
                  HarvqBanner(message: _notice!, icon: LucideIcons.circleCheck, isInfo: true),
                  const SizedBox(height: 10),
                ],
                if (_loading)
                  Column(
                    children: List.generate(
                      3,
                      (_) => const Padding(
                        padding: EdgeInsets.only(bottom: 10),
                        child: HarvqShimmerBox(height: 124, radius: 10),
                      ),
                    ),
                  )
                else if (_bookings.isEmpty)
                  HarvqCard(
                    child: Text(
                      'No bookings in today\'s queue yet.',
                      style: TextStyle(color: t.muted, fontSize: 13),
                    ),
                  )
                else
                  ..._bookings.map((b) {
                    final id = b['_id'].toString();
                    final busy = _busyId == id;
                    final stage = (b['procurementStage'] ?? 'booked').toString();
                    final nextStage = OfficerQueueLogic.nextStageFor(b);
                    final ringing = callsEnabled && isBookingCallRinging(b);
                    final farmerName = b['farmer'] is Map
                        ? (b['farmer']['name'] ?? 'Farmer').toString()
                        : 'Farmer';
                    final mobile = b['farmer'] is Map
                        ? (b['farmer']['mobileNumber'] ?? '').toString()
                        : '';

                    return Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: HarvqCard(
                        strongBorder: ringing || OfficerQueueLogic.canCallNext(b),
                        color: ringing ? t.accentLight : t.surface,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                HarvqBadge(
                                  label: OfficerQueueLogic.stageLabel(stage),
                                  background: t.primaryLight,
                                ),
                                const Spacer(),
                                Text(
                                  '${b['startTime'] ?? ''}–${b['endTime'] ?? ''}',
                                  style: context.monoStyle(fontSize: 11, color: t.muted),
                                ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Text(
                              (b['token'] ?? '').toString(),
                              style: context.monoStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                                color: t.primary,
                              ),
                            ),
                            Text(
                              mobile.isEmpty ? farmerName : '$farmerName · $mobile',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                            const SizedBox(height: 10),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: [
                                if (ringing)
                                  HarvqButton(
                                    label: 'Join Call',
                                    icon: LucideIcons.phoneCall,
                                    fullWidth: false,
                                    onPressed: activeCall.isActive
                                        ? null
                                        : () => ref
                                            .read(callControllerProvider.notifier)
                                            .startCall(
                                              bookingId: id,
                                              label: '${b['token']} · $farmerName',
                                            ),
                                  ),
                                if (OfficerQueueLogic.canCheckIn(b, todayIso: _today))
                                  HarvqButton(
                                    label: 'Check In',
                                    fullWidth: false,
                                    loading: busy,
                                    variant: HarvqButtonVariant.outline,
                                    onPressed: () => _runAction(
                                      id,
                                      () => ref.read(apiClientProvider).dio.post<dynamic>('/queue/$id/check-in'),
                                      'Checked in ${b['token']}.',
                                    ),
                                  ),
                                if (OfficerQueueLogic.canCallNext(b))
                                  HarvqButton(
                                    label: 'Call Next',
                                    fullWidth: false,
                                    loading: busy,
                                    onPressed: () => _runAction(
                                      id,
                                      () => ref.read(apiClientProvider).dio.post<dynamic>('/queue/$id/call-next'),
                                      'Called ${b['token']}.',
                                    ),
                                  ),
                                if (OfficerQueueLogic.canMarkAbsent(b))
                                  HarvqButton(
                                    label: 'Mark Absent',
                                    fullWidth: false,
                                    loading: busy,
                                    variant: HarvqButtonVariant.outline,
                                    onPressed: () => _runAction(
                                      id,
                                      () => ref.read(apiClientProvider).dio.post<dynamic>('/queue/$id/mark-absent'),
                                      'Marked ${b['token']} absent.',
                                    ),
                                  ),
                                if (OfficerQueueLogic.canRecordQuantity(b))
                                  HarvqButton(
                                    label: 'Weigh',
                                    icon: LucideIcons.scale,
                                    fullWidth: false,
                                    variant: HarvqButtonVariant.secondary,
                                    onPressed: busy ? null : () => _openQuantitySheet(b),
                                  ),
                                if (nextStage != null)
                                  HarvqButton(
                                    label: OfficerQueueLogic.nextStageLabels[stage] ?? 'Advance',
                                    fullWidth: false,
                                    loading: busy,
                                    onPressed: () => _runAction(
                                      id,
                                      () => ref.read(apiClientProvider).dio.post<dynamic>(
                                        '/procurement/$id/stage',
                                        data: {'stage': nextStage},
                                      ),
                                      '${b['token']} moved to ${OfficerQueueLogic.stageLabel(nextStage)}.',
                                    ),
                                  ),
                                if (OfficerQueueLogic.canRequestPayment(b))
                                  HarvqButton(
                                    label: 'Request Payment',
                                    icon: LucideIcons.indianRupee,
                                    fullWidth: false,
                                    loading: busy,
                                    variant: HarvqButtonVariant.secondary,
                                    onPressed: () => _runAction(
                                      id,
                                      () => ref.read(apiClientProvider).dio.post<dynamic>('/payments/$id/request'),
                                      'Payment requested for ${b['token']}.',
                                    ),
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
        1 => const OfficerTodayTab(),
        2 => const OfficerWalkInTab(),
        _ => const OfficerMoreTab(),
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
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                          decoration: BoxDecoration(
                            color: active ? t.primaryLight : Colors.transparent,
                            borderRadius: BorderRadius.circular(t.radiusSm),
                          ),
                          child: Icon(
                            item.icon,
                            size: 19,
                            color: active ? t.primary : t.muted,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          item.label,
                          style: TextStyle(
                            fontSize: 11,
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
