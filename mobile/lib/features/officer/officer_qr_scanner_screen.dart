import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:permission_handler/permission_handler.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/offline/booking_state.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import 'qr_token_parser.dart';

/// Native camera QR Pass Scanner for officers.
/// - Requests CAMERA permission ONLY when this screen opens.
/// - Debounces & pauses scanning while confirming check-in.
/// - Always provides manual token entry fallback.
class OfficerQrScannerScreen extends ConsumerStatefulWidget {
  final List<Map<String, dynamic>> currentQueue;
  final Future<void> Function()? onCheckedIn;

  const OfficerQrScannerScreen({
    super.key,
    this.currentQueue = const [],
    this.onCheckedIn,
  });

  @override
  ConsumerState<OfficerQrScannerScreen> createState() =>
      _OfficerQrScannerScreenState();
}

class _OfficerQrScannerScreenState
    extends ConsumerState<OfficerQrScannerScreen> {
  final _manualCtrl = TextEditingController();
  MobileScannerController? _scannerCtrl;

  bool _checkingPermission = true;
  bool _cameraGranted = false;
  bool _permanentlyDenied = false;
  bool _paused = false;

  String? _lastScanRaw;
  DateTime? _lastScanAt;

  String _activeToken = '';
  Map<String, dynamic>? _booking;
  ScanValidationResult? _validation;
  bool _resolving = false;
  bool _checkingIn = false;
  String? _error;
  String? _success;

  @override
  void initState() {
    super.initState();
    _ensureCameraPermission();
  }

  @override
  void dispose() {
    _manualCtrl.dispose();
    _scannerCtrl?.dispose();
    super.dispose();
  }

  Future<void> _ensureCameraPermission() async {
    final status = await Permission.camera.request();
    if (!mounted) return;
    if (status.isGranted) {
      setState(() {
        _checkingPermission = false;
        _cameraGranted = true;
        _permanentlyDenied = false;
        _scannerCtrl = MobileScannerController(
          detectionSpeed: DetectionSpeed.normal,
          facing: CameraFacing.back,
        );
      });
    } else {
      setState(() {
        _checkingPermission = false;
        _cameraGranted = false;
        _permanentlyDenied = status.isPermanentlyDenied;
      });
    }
  }

  void _onBarcodeDetected(BarcodeCapture capture) {
    if (_paused || _resolving || _checkingIn) return;
    final raw = capture.barcodes.firstOrNull?.rawValue;
    if (raw == null || raw.trim().isEmpty) return;

    // Debounce rapid duplicate reads of the same QR code.
    final now = DateTime.now();
    if (_lastScanRaw == raw &&
        _lastScanAt != null &&
        now.difference(_lastScanAt!) < const Duration(seconds: 3)) {
      return;
    }
    _lastScanRaw = raw;
    _lastScanAt = now;

    final token = QrTokenParser.extractToken(raw);
    if (token.isEmpty) return;
    _paused = true;
    _scannerCtrl?.stop();
    _manualCtrl.text = token;
    _resolveToken(token);
  }

  Future<void> _resolveToken(String rawInput) async {
    final token = QrTokenParser.extractToken(rawInput);
    if (token.isEmpty) return;

    setState(() {
      _activeToken = token;
      _booking = null;
      _validation = null;
      _error = null;
      _success = null;
      _resolving = true;
    });

    if (!QrTokenParser.isValidFormat(token)) {
      setState(() {
        _resolving = false;
        _validation = const ScanValidationResult(
          ScanValidationStatus.invalidPayload,
          'This QR code is not a valid HarvQ booking token.',
        );
      });
      return;
    }

    final officerCentreId =
        ref.read(authControllerProvider).session?.profile['centreId']?.toString();
    final today = BookingState.todayIST();

    // Check locally loaded queue first for instant response.
    final local = widget.currentQueue.cast<Map<String, dynamic>?>().firstWhere(
          (b) => (b?['token'] ?? '').toString().toUpperCase() == token,
          orElse: () => null,
        );

    if (local != null) {
      setState(() {
        _booking = local;
        _validation = validateBookingForCheckIn(
          local,
          officerCentreId: officerCentreId,
          todayIst: today,
        );
        _resolving = false;
      });
      return;
    }

    // Fallback to backend token lookup (handles other dates/pages and wrong-centre 403).
    try {
      final res = await ref.read(apiClientProvider).dio.get<dynamic>(
            '/bookings/token/${Uri.encodeComponent(token)}',
          );
      final data = res.data;
      final booking = data is Map && data['booking'] is Map
          ? Map<String, dynamic>.from(data['booking'] as Map)
          : null;
      if (booking == null) {
        setState(() {
          _resolving = false;
          _validation = const ScanValidationResult(
            ScanValidationStatus.notFound,
            'No booking found for this token.',
          );
        });
        return;
      }
      setState(() {
        _booking = booking;
        _validation = validateBookingForCheckIn(
          booking,
          officerCentreId: officerCentreId,
          todayIst: today,
        );
        _resolving = false;
      });
    } on DioException catch (e) {
      setState(() {
        _resolving = false;
        if (e.response?.statusCode == 403) {
          _validation = const ScanValidationResult(
            ScanValidationStatus.wrongCentre,
            'This token belongs to another procurement centre.',
          );
        } else if (e.response?.statusCode == 404) {
          _validation = const ScanValidationResult(
            ScanValidationStatus.notFound,
            'No booking found for this token.',
          );
        } else {
          _error = ApiClient.messageFrom(
            e,
            fallback: 'Could not verify token. Check your connection and retry.',
          );
        }
      });
    } catch (e) {
      setState(() {
        _resolving = false;
        _error = ApiClient.messageFrom(e, fallback: 'Could not verify token.');
      });
    }
  }

  Future<void> _confirmCheckIn() async {
    final bookingId = _booking?['_id']?.toString();
    if (bookingId == null) return;
    setState(() {
      _checkingIn = true;
      _error = null;
      _success = null;
    });
    try {
      await ref
          .read(apiClientProvider)
          .dio
          .post<dynamic>('/queue/$bookingId/check-in');
      await widget.onCheckedIn?.call();
      if (!mounted) return;
      setState(() {
        _success = 'Checked in $_activeToken';
        _validation = const ScanValidationResult(
          ScanValidationStatus.alreadyCheckedIn,
          'Already checked in.',
        );
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = ApiClient.messageFrom(e, fallback: 'Check-in failed.');
        });
      }
    } finally {
      if (mounted) setState(() => _checkingIn = false);
    }
  }

  void _resumeScanning() {
    setState(() {
      _paused = false;
      _activeToken = '';
      _booking = null;
      _validation = null;
      _error = null;
      _success = null;
      _manualCtrl.clear();
    });
    _scannerCtrl?.start();
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Scan QR Gate Pass'),
        actions: [
          if (_cameraGranted && _scannerCtrl != null)
            IconButton(
              onPressed: () => _scannerCtrl?.toggleTorch(),
              tooltip: 'Toggle flash',
              icon: Icon(LucideIcons.flashlight, size: 19, color: t.ink),
            ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_checkingPermission)
              const HarvqShimmerBox(height: 240, radius: 12)
            else if (_cameraGranted && _scannerCtrl != null)
              ClipRRect(
                borderRadius: BorderRadius.circular(t.radiusMd),
                child: SizedBox(
                  height: 260,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      MobileScanner(
                        controller: _scannerCtrl!,
                        onDetect: _onBarcodeDetected,
                      ),
                      if (_paused)
                        Container(
                          color: t.ink.withValues(alpha: 0.55),
                          alignment: Alignment.center,
                          child: HarvqButton(
                            label: 'Scan another pass',
                            icon: LucideIcons.scanLine,
                            fullWidth: false,
                            onPressed: _resumeScanning,
                          ),
                        ),
                    ],
                  ),
                ),
              )
            else
              HarvqCard(
                color: t.accentLight,
                strongBorder: true,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(LucideIcons.cameraOff, size: 18, color: t.accent),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            _permanentlyDenied
                                ? 'Camera permission permanently denied'
                                : 'Camera permission needed to scan QR passes',
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              color: t.accent,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    const Text(
                      'You can still enter the booking token manually below.',
                      style: TextStyle(fontSize: 12),
                    ),
                    const SizedBox(height: 10),
                    HarvqButton(
                      label: _permanentlyDenied
                          ? 'Open Android Settings'
                          : 'Allow camera',
                      icon: LucideIcons.settings,
                      fullWidth: false,
                      variant: HarvqButtonVariant.outline,
                      onPressed: _permanentlyDenied
                          ? openAppSettings
                          : _ensureCameraPermission,
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 16),
            HarvqTextField(
              label: 'Manual token lookup',
              hint: 'e.g. TNJ-001-20261220-PADDY-S1-Q01',
              controller: _manualCtrl,
              useMono: true,
              prefixIcon: LucideIcons.keyboard,
              suffix: IconButton(
                onPressed: () => _resolveToken(_manualCtrl.text),
                tooltip: 'Verify token',
                icon: Icon(LucideIcons.search, size: 18, color: t.primary),
              ),
            ),
            const SizedBox(height: 10),
            HarvqButton(
              label: 'Verify Token',
              icon: LucideIcons.searchCheck,
              variant: HarvqButtonVariant.secondary,
              loading: _resolving,
              onPressed: () => _resolveToken(_manualCtrl.text),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              HarvqBanner(
                message: _error!,
                icon: LucideIcons.circleAlert,
                isError: true,
              ),
              const SizedBox(height: 8),
              HarvqButton(
                label: 'Retry Lookup',
                variant: HarvqButtonVariant.outline,
                onPressed: () => _resolveToken(_activeToken),
              ),
            ],
            if (_success != null) ...[
              const SizedBox(height: 12),
              HarvqBanner(
                message: _success!,
                icon: LucideIcons.circleCheck,
                isInfo: true,
              ),
            ],
            if (_validation != null) ...[
              const SizedBox(height: 14),
              HarvqCard(
                color: _validation!.canCheckIn
                    ? t.primaryLight
                    : _validation!.status ==
                            ScanValidationStatus.alreadyCheckedIn
                        ? t.surfaceAlt
                        : t.dangerLight,
                strongBorder: true,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    HarvqBadge(
                      label: switch (_validation!.status) {
                        ScanValidationStatus.valid => 'VALID PASS',
                        ScanValidationStatus.alreadyCheckedIn => 'ALREADY CHECKED IN',
                        ScanValidationStatus.wrongCentre => 'WRONG CENTRE',
                        ScanValidationStatus.expiredOrClosed => 'CLOSED / WRONG DATE',
                        ScanValidationStatus.invalidPayload => 'INVALID QR',
                        ScanValidationStatus.notFound => 'NOT FOUND',
                      },
                      background: t.surface,
                      foreground: _validation!.canCheckIn
                          ? t.primary
                          : _validation!.status ==
                                  ScanValidationStatus.alreadyCheckedIn
                              ? t.muted
                              : t.danger,
                    ),
                    const SizedBox(height: 8),
                    if (_activeToken.isNotEmpty)
                      Text(
                        _activeToken,
                        style: context.monoStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    const SizedBox(height: 4),
                    Text(
                      _validation!.message,
                      style: const TextStyle(fontSize: 13),
                    ),
                    if (_booking != null) ...[
                      const SizedBox(height: 8),
                      Text(
                        '${_booking!['farmer'] is Map ? (_booking!['farmer']['name'] ?? 'Farmer') : 'Farmer'} · ${_booking!['startTime'] ?? ''}–${_booking!['endTime'] ?? ''} · ${_booking!['crop'] ?? ''}',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                    if (_validation!.canCheckIn) ...[
                      const SizedBox(height: 12),
                      HarvqButton(
                        label: 'Check In Farmer',
                        icon: LucideIcons.circleCheck,
                        loading: _checkingIn,
                        onPressed: _confirmCheckIn,
                      ),
                    ],
                    if (_paused) ...[
                      const SizedBox(height: 8),
                      HarvqButton(
                        label: 'Scan Next',
                        variant: HarvqButtonVariant.outline,
                        onPressed: _resumeScanning,
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
