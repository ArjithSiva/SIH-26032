import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../../core/api/api_client.dart';
import '../../core/api/etag_poller.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/offline/booking_state.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import 'kiosk_logic.dart';

/// Public non-PII Yard Live Token TV / Kiosk Display Mode.
/// - Immersive full-screen + wakelock while active, restored cleanly on exit.
/// - Exit guard (4-digit PIN dialog, default `2603`).
/// - Idle timer resets open overlays back to the live board.
class KioskDisplayScreen extends ConsumerStatefulWidget {
  final String centreCode;
  const KioskDisplayScreen({super.key, required this.centreCode});

  @override
  ConsumerState<KioskDisplayScreen> createState() => _KioskDisplayScreenState();
}

class _KioskDisplayScreenState extends ConsumerState<KioskDisplayScreen> {
  Map<String, dynamic>? _data;
  String? _error;
  DateTime _now = DateTime.now();
  DateTime _lastInteraction = DateTime.now();
  bool _dialogOpen = false;

  EtagPoller? _poller;
  Timer? _clockTimer;
  Timer? _idleTimer;

  @override
  void initState() {
    super.initState();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    WakelockPlus.enable().catchError((_) {});

    _poller = EtagPoller(
      dio: ref.read(apiClientProvider).dio,
      path: '/queue/kiosk/${Uri.encodeComponent(widget.centreCode)}',
      interval: const Duration(seconds: 6),
      onData: (data) {
        if (!mounted) return;
        if (data is Map) {
          setState(() {
            _data = Map<String, dynamic>.from(data);
            _error = null;
          });
        }
      },
      onError: (e) {
        if (!mounted) return;
        setState(() {
          _error = ApiClient.messageFrom(e, fallback: 'Could not load yard display.');
        });
      },
    )..start();

    _clockTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _now = DateTime.now());
    });

    _idleTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (!mounted || !_dialogOpen) return;
      if (KioskLogic.shouldResetForIdle(
        lastInteraction: _lastInteraction,
        now: DateTime.now(),
      )) {
        Navigator.of(context, rootNavigator: true).maybePop();
      }
    });
  }

  @override
  void dispose() {
    _poller?.stop();
    _clockTimer?.cancel();
    _idleTimer?.cancel();
    WakelockPlus.disable().catchError((_) {});
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    super.dispose();
  }

  void _touch() {
    _lastInteraction = DateTime.now();
  }

  Future<void> _promptExit() async {
    _touch();
    final pinCtrl = TextEditingController();
    String? pinError;
    _dialogOpen = true;
    final allowed = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          backgroundColor: ctx.tokens.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ctx.tokens.radiusMd),
            side: BorderSide(color: ctx.tokens.borderStrong, width: 1),
          ),
          title: const Text('Exit Kiosk Mode'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Enter the officer PIN to exit (default demo PIN: 2603).', style: TextStyle(fontSize: 12)),
              const SizedBox(height: 10),
              HarvqTextField(
                label: 'PIN',
                controller: pinCtrl,
                keyboardType: TextInputType.number,
                obscureText: true,
                maxLength: 6,
                useMono: true,
                errorText: pinError,
                onChanged: (_) => _touch(),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: Text('Stay', style: TextStyle(color: ctx.tokens.muted)),
            ),
            TextButton(
              onPressed: () {
                if (KioskLogic.verifyExitPin(pinCtrl.text)) {
                  Navigator.of(ctx).pop(true);
                } else {
                  setDialogState(() => pinError = 'Incorrect PIN');
                }
              },
              child: Text('Exit', style: TextStyle(color: ctx.tokens.primary, fontWeight: FontWeight.w700)),
            ),
          ],
        ),
      ),
    );
    _dialogOpen = false;
    pinCtrl.dispose();
    if (allowed == true && mounted) {
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final isTa = i18n.lang == 'ta';
    final centre = _data?['centre'] is Map ? _data!['centre'] as Map : const {};
    final summary = _data?['summary'] is Map ? _data!['summary'] as Map : const {};
    final nowServing = _data?['nowServing'] is List ? _data!['nowServing'] as List : const [];
    final nextUp = _data?['nextUp'] is List ? _data!['nextUp'] as List : const [];
    final clockText =
        '${_now.hour.toString().padLeft(2, '0')}:${_now.minute.toString().padLeft(2, '0')}:${_now.second.toString().padLeft(2, '0')}';

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _promptExit();
      },
      child: Listener(
        onPointerDown: (_) => _touch(),
        child: Scaffold(
        backgroundColor: t.bg,
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              children: [
                // Top Yard Banner
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  decoration: BoxDecoration(
                    color: t.primary,
                    borderRadius: BorderRadius.circular(t.radiusMd),
                    border: Border.all(color: t.primaryDark, width: 1),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${isTa ? 'நேரடி வரிசை' : 'LIVE BOARD'} · ${widget.centreCode}',
                              style: context.monoStyle(fontSize: 11, color: t.accentLight, fontWeight: FontWeight.w700),
                            ),
                            Text(
                              (centre['name'] ?? widget.centreCode).toString(),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: t.surface),
                            ),
                          ],
                        ),
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(clockText, style: context.monoStyle(fontSize: 17, color: t.accentLight, fontWeight: FontWeight.w700)),
                          Text(
                            (_data?['date'] ?? BookingState.todayIST()).toString(),
                            style: context.monoStyle(fontSize: 10, color: t.surface),
                          ),
                        ],
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        onPressed: () {
                          _touch();
                          ref.read(i18nProvider.notifier).setLanguage(isTa ? 'en' : 'ta');
                        },
                        tooltip: 'Toggle EN/TA',
                        icon: Icon(LucideIcons.languages, size: 19, color: t.surface),
                      ),
                      IconButton(
                        onPressed: _promptExit,
                        tooltip: 'Exit Kiosk',
                        icon: Icon(LucideIcons.lock, size: 18, color: t.surface),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                if (_error != null) ...[
                  HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
                  const SizedBox(height: 10),
                ],
                // KPI Strip
                Row(
                  children: [
                    _KioskKpi(isTa ? 'மொத்தம்' : 'BOOKED', '${summary['totalBooked'] ?? 0}', t.primary),
                    const SizedBox(width: 8),
                    _KioskKpi(isTa ? 'இப்போது' : 'SERVING', '${summary['processing'] ?? 0}', t.accent),
                    const SizedBox(width: 8),
                    _KioskKpi(isTa ? 'காத்திருப்பு' : 'WAITING', '${summary['waiting'] ?? 0}', t.ink),
                    const SizedBox(width: 8),
                    _KioskKpi(isTa ? 'முடிந்தது' : 'DONE', '${summary['completed'] ?? 0}', t.success),
                  ],
                ),
                const SizedBox(height: 12),
                Expanded(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Expanded(
                        child: HarvqCard(
                          strongBorder: true,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                isTa ? 'இப்போது அழைக்கப்படுவது' : 'NOW SERVING',
                                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: t.accent),
                              ),
                              const SizedBox(height: 10),
                              if (nowServing.isEmpty)
                                Expanded(
                                  child: Center(
                                    child: Text(
                                      isTa ? 'இன்னும் அழைக்கப்படவில்லை' : 'No token called yet',
                                      style: TextStyle(color: t.muted),
                                    ),
                                  ),
                                )
                              else
                                Expanded(
                                  child: ListView(
                                    children: nowServing.map((b) {
                                      final tok = b is Map ? (b['token'] ?? '').toString() : '';
                                      final time = b is Map ? '${b['startTime'] ?? ''}–${b['endTime'] ?? ''}' : '';
                                      return Padding(
                                        padding: const EdgeInsets.only(bottom: 8),
                                        child: HarvqCard(
                                          color: t.primaryLight,
                                          strongBorder: true,
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                tok,
                                                style: context.monoStyle(
                                                  fontSize: 17,
                                                  fontWeight: FontWeight.w700,
                                                  color: t.primary,
                                                ),
                                              ),
                                              Text(time, style: context.monoStyle(fontSize: 11, color: t.muted)),
                                            ],
                                          ),
                                        ),
                                      );
                                    }).toList(),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: HarvqCard(
                          strongBorder: true,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                isTa ? 'அடுத்து' : 'NEXT UP',
                                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: t.primary),
                              ),
                              const SizedBox(height: 10),
                              if (nextUp.isEmpty)
                                Expanded(
                                  child: Center(
                                    child: Text(
                                      isTa ? 'காத்திருப்பு இல்லை' : 'No waiting tokens',
                                      style: TextStyle(color: t.muted),
                                    ),
                                  ),
                                )
                              else
                                Expanded(
                                  child: ListView.separated(
                                    itemCount: nextUp.length,
                                    separatorBuilder: (_, _) => const Divider(height: 12),
                                    itemBuilder: (_, idx) {
                                      final b = nextUp[idx] is Map ? nextUp[idx] as Map : const {};
                                      return Row(
                                        children: [
                                          Expanded(
                                            child: Text(
                                              (b['token'] ?? '').toString(),
                                              style: context.monoStyle(fontSize: 13, fontWeight: FontWeight.w700),
                                            ),
                                          ),
                                          Text(
                                            (b['startTime'] ?? '').toString(),
                                            style: context.monoStyle(fontSize: 11, color: t.muted),
                                          ),
                                        ],
                                      );
                                    },
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
    );
  }
}

class _KioskKpi extends StatelessWidget {
  final String label;
  final String value;
  final Color color;
  const _KioskKpi(this.label, this.value, this.color);

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: HarvqCard(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 10),
        child: Column(
          children: [
            Text(
              value,
              style: context.monoStyle(fontSize: 22, fontWeight: FontWeight.w700, color: color),
            ),
            Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
      ),
    );
  }
}
