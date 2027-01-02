import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/api/api_client.dart';
import '../../core/api/etag_poller.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/offline/booking_state.dart';
import '../../core/offline/farmer_cache.dart';
import '../../core/speech/speak_button.dart';
import '../../core/speech/speech_builders.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import '../calls/call_controller.dart';
import 'farmer_data_provider.dart';

class TrackBookingScreen extends ConsumerStatefulWidget {
  final String token;
  const TrackBookingScreen({super.key, required this.token});

  @override
  ConsumerState<TrackBookingScreen> createState() => _TrackBookingScreenState();
}

class _TrackBookingScreenState extends ConsumerState<TrackBookingScreen> {
  Map<String, dynamic>? _booking;
  Map<String, dynamic>? _queue;
  bool _loading = true;
  bool _fromCache = false;
  bool _cancelling = false;
  String? _error;
  EtagPoller? _poller;

  @override
  void initState() {
    super.initState();
    _loadOfflineThenPoll();
  }

  Future<void> _loadOfflineThenPoll() async {
    final cache = ref.read(farmerCacheProvider);
    final cached = await cache.readGatePass(widget.token);
    if (mounted && cached.payload != null) {
      final p = cached.payload!;
      setState(() {
        _booking = p['booking'] is Map ? Map<String, dynamic>.from(p['booking'] as Map) : p;
        _queue = p['queue'] is Map ? Map<String, dynamic>.from(p['queue'] as Map) : null;
        _loading = false;
        _fromCache = true;
      });
    }

    _poller = EtagPoller(
      dio: ref.read(apiClientProvider).dio,
      path: '/bookings/token/${widget.token}',
      interval: const Duration(seconds: 8),
      onData: (data) async {
        if (data is Map) {
          final map = Map<String, dynamic>.from(data);
          final booking = map['booking'] is Map
              ? Map<String, dynamic>.from(map['booking'] as Map)
              : map;
          final queue = map['queue'] is Map
              ? Map<String, dynamic>.from(map['queue'] as Map)
              : null;
          await cache.saveGatePass(widget.token, {'booking': booking, 'queue': ?queue});
          if (mounted) {
            setState(() {
              _booking = booking;
              _queue = queue;
              _loading = false;
              _fromCache = false;
              _error = null;
            });
          }
        }
      },
      onError: (err) {
        if (mounted && _booking == null) {
          setState(() {
            _loading = false;
            _error = ApiClient.messageFrom(err, fallback: 'Could not load gate pass.');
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

  Future<void> _cancelBooking() async {
    final id = _booking?['_id']?.toString();
    if (id == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: ctx.tokens.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ctx.tokens.radiusMd),
          side: BorderSide(color: ctx.tokens.borderStrong, width: 1),
        ),
        title: const Text('Cancel booking?'),
        content: const Text('Your reserved slot will be released for other farmers.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: Text('Keep slot', style: TextStyle(color: ctx.tokens.muted)),
          ),
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text('Cancel slot', style: TextStyle(color: ctx.tokens.danger)),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() => _cancelling = true);
    try {
      await ref.read(apiClientProvider).dio.delete<dynamic>('/bookings/$id/cancel');
      await _poller?.refreshNow();
      await ref.read(farmerBookingsProvider.notifier).load();
    } catch (e) {
      if (mounted) {
        setState(() => _error = ApiClient.messageFrom(e, fallback: 'Could not cancel booking.'));
      }
    } finally {
      if (mounted) setState(() => _cancelling = false);
    }
  }

  void _sharePass() {
    final b = _booking;
    if (b == null) return;
    final centre = b['centre'] is Map ? (b['centre']['name'] ?? 'TNCSC DPC') : 'TNCSC DPC';
    final text = [
      'HarvQ Gate Pass',
      'Token: ${b['token'] ?? widget.token}',
      'Centre: $centre',
      'Date: ${b['date'] ?? ''}',
      'Slot: ${b['startTime'] ?? ''}–${b['endTime'] ?? ''}',
      'Crop: ${b['crop'] ?? ''} (${b['plannedQuantity'] ?? b['quantity'] ?? '-'} bags)',
    ].join('\n');
    Share.share(text);
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final b = _booking;

    return Scaffold(
      appBar: AppBar(
        title: Text(i18n.tx('QR Gate Pass')),
        actions: [
          if (b != null)
            IconButton(
              onPressed: _sharePass,
              tooltip: i18n.tx('Share'),
              icon: Icon(LucideIcons.share2, size: 19, color: t.ink),
            ),
        ],
      ),
      body: SafeArea(
        child: _loading
            ? const Padding(
                padding: EdgeInsets.all(16),
                child: HarvqShimmerBox(height: 360, radius: 14),
              )
            : b == null
                ? Padding(
                    padding: const EdgeInsets.all(20),
                    child: HarvqBanner(
                      message: _error ?? i18n.tx('Gate pass not found.'),
                      icon: LucideIcons.circleAlert,
                      isError: true,
                    ),
                  )
                : RefreshIndicator(
                    color: t.primary,
                    onRefresh: () async => _poller?.refreshNow(),
                    child: ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        if (_error != null) ...[
                          HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
                          const SizedBox(height: 12),
                        ],
                        HarvqCard(
                          padding: const EdgeInsets.all(20),
                          strongBorder: true,
                          child: Column(
                            children: [
                              Row(
                                children: [
                                  HarvqBadge(label: BookingState.statusLabel(b)),
                                  if (_fromCache) ...[
                                    const SizedBox(width: 8),
                                    HarvqBadge(
                                      label: i18n.tx('Saved offline copy'),
                                      background: t.accentLight,
                                      foreground: t.accent,
                                    ),
                                  ],
                                  const Spacer(),
                                  SpeakButton(
                                    id: 'gate-pass-read',
                                    text: SpeechBuilders.gatePass(b, lang: i18n.lang),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 16),
                              Container(
                                padding: const EdgeInsets.all(14),
                                decoration: BoxDecoration(
                                  color: t.surface,
                                  borderRadius: BorderRadius.circular(t.radiusMd),
                                  border: Border.all(color: t.borderStrong, width: 1),
                                ),
                                child: QrImageView(
                                  data: (b['token'] ?? widget.token).toString(),
                                  version: QrVersions.auto,
                                  size: 200,
                                  backgroundColor: t.surface,
                                ),
                              ),
                              const SizedBox(height: 14),
                              Text(
                                (b['token'] ?? widget.token).toString(),
                                textAlign: TextAlign.center,
                                style: context.monoStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w700,
                                  color: t.primary,
                                ),
                              ),
                              const SizedBox(height: 14),
                              const Divider(),
                              const SizedBox(height: 12),
                              _PassRow(
                                label: i18n.tx('Centre'),
                                value: b['centre'] is Map
                                    ? (b['centre']['name'] ?? 'TNCSC DPC').toString()
                                    : 'TNCSC DPC',
                              ),
                              _PassRow(
                                label: i18n.tx('Date'),
                                value: (b['date'] ?? '').toString(),
                                mono: true,
                              ),
                              _PassRow(
                                label: i18n.tx('Time'),
                                value: '${b['startTime'] ?? ''}–${b['endTime'] ?? ''}',
                                mono: true,
                              ),
                              _PassRow(
                                label: i18n.tx('Crop'),
                                value:
                                    '${b['crop'] ?? ''} · ${b['plannedQuantity'] ?? b['quantity'] ?? '-'} ${b['unit'] ?? 'bags'}',
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 14),

                        // Live queue card (never fabricates numbers offline!)
                        if (_queue != null && !_fromCache)
                          HarvqCard(
                            color: t.primaryLight,
                            strongBorder: true,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        i18n.tx('Live queue status'),
                                        style: TextStyle(
                                          fontSize: 14,
                                          fontWeight: FontWeight.w700,
                                          color: t.primary,
                                        ),
                                      ),
                                    ),
                                    SpeakButton(
                                      id: 'queue-status-read',
                                      text: SpeechBuilders.queue(b, _queue, lang: i18n.lang),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        '${_queue!['aheadCount'] ?? '-'} ahead',
                                        style: context.monoStyle(
                                          fontSize: 18,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ),
                                    Expanded(
                                      child: Text(
                                        '~${_queue!['estimatedWaitMinutes'] ?? '-'} min wait',
                                        textAlign: TextAlign.end,
                                        style: context.monoStyle(
                                          fontSize: 14,
                                          color: t.muted,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),

                        const SizedBox(height: 14),
                        if (ref.watch(callsEnabledProvider).valueOrNull == true &&
                            !_fromCache &&
                            (b['queueStatus'] == 'waiting' ||
                                b['queueStatus'] == 'processing')) ...[
                          HarvqButton(
                            label: i18n.tx('Call Centre'),
                            icon: LucideIcons.phoneCall,
                            onPressed: ref.watch(callControllerProvider).isActive
                                ? null
                                : () => ref
                                    .read(callControllerProvider.notifier)
                                    .startCall(
                                      bookingId: b['_id'].toString(),
                                      label: b['centre'] is Map
                                          ? (b['centre']['name'] ?? 'TNCSC DPC').toString()
                                          : 'TNCSC DPC',
                                    ),
                          ),
                          const SizedBox(height: 10),
                        ],
                        HarvqButton(
                          label: i18n.tx('Share Gate Pass'),
                          icon: LucideIcons.share2,
                          variant: HarvqButtonVariant.secondary,
                          onPressed: _sharePass,
                        ),
                        if (b['queueStatus'] == 'waiting' &&
                            b['procurementStage'] == 'booked') ...[
                          const SizedBox(height: 10),
                          HarvqButton(
                            label: i18n.tx('Cancel Booking'),
                            icon: LucideIcons.xCircle,
                            variant: HarvqButtonVariant.danger,
                            loading: _cancelling,
                            onPressed: _cancelBooking,
                          ),
                        ],
                      ],
                    ),
                  ),
      ),
    );
  }
}

class _PassRow extends StatelessWidget {
  final String label;
  final String value;
  final bool mono;

  const _PassRow({
    required this.label,
    required this.value,
    this.mono = false,
  });

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 84,
            child: Text(label, style: TextStyle(fontSize: 13, color: t.muted)),
          ),
          Expanded(
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: mono
                  ? context.monoStyle(fontSize: 13, fontWeight: FontWeight.w600)
                  : const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}
