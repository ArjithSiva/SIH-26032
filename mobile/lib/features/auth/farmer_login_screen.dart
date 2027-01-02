import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/auth/auth_models.dart';
import '../../core/config/app_config.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import 'language_picker_sheet.dart';

class FarmerLoginScreen extends ConsumerStatefulWidget {
  const FarmerLoginScreen({super.key});

  @override
  ConsumerState<FarmerLoginScreen> createState() => _FarmerLoginScreenState();
}

class _FarmerLoginScreenState extends ConsumerState<FarmerLoginScreen> {
  final _mobileCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();

  bool _otpSent = false;
  bool _loading = false;
  String? _error;
  String? _devCode;

  @override
  void dispose() {
    _mobileCtrl.dispose();
    _otpCtrl.dispose();
    super.dispose();
  }

  Future<void> _requestOtp() async {
    final mobile = _mobileCtrl.text.trim();
    if (!RegExp(r'^[6-9]\d{9}$').hasMatch(mobile)) {
      setState(() => _error = 'Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
      _devCode = null;
    });
    try {
      final api = ref.read(apiClientProvider);
      final res = await api.dio.post<dynamic>(
        '/auth/farmer/request-otp',
        data: {'mobileNumber': mobile},
      );
      final data = res.data;
      setState(() {
        _otpSent = true;
        if (data is Map && data['devCode'] != null) {
          _devCode = data['devCode'].toString();
        }
      });
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _verifyOtp() async {
    final mobile = _mobileCtrl.text.trim();
    final code = _otpCtrl.text.trim();
    if (code.length < 4) {
      setState(() => _error = 'Enter the OTP code sent to your mobile.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final api = ref.read(apiClientProvider);
      final res = await api.dio.post<dynamic>(
        '/auth/farmer/verify-otp',
        data: {'mobileNumber': mobile, 'code': code},
      );
      final data = res.data;
      if (data is Map && data['token'] != null && data['farmer'] is Map) {
        await ref.read(authControllerProvider.notifier).login(
              data['token'].toString(),
              Map<String, dynamic>.from(data['farmer'] as Map),
              UserRole.farmer,
            );
        if (mounted) context.go('/farmer/home');
      } else {
        setState(() => _error = 'Unexpected login response from server.');
      }
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final auth = ref.watch(authControllerProvider);
    final i18n = ref.watch(i18nProvider);
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    Widget body = SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 20),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 440),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const HarvqLogo(size: 46),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            AppConfig.appName,
                            style: Theme.of(context).textTheme.titleLarge,
                          ),
                          Text(
                            i18n.tx('DPC Smart Procurement Queue System'),
                            style: Theme.of(context).textTheme.bodySmall,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ],
                      ),
                    ),
                    const LanguageIconButton(),
                  ],
                ),
                const SizedBox(height: 20),
                if (auth.showV2UpgradeNotice) ...[
                  HarvqCard(
                    color: t.primaryLight,
                    strongBorder: true,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Icon(LucideIcons.sparkles, size: 17, color: t.primary),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                i18n.tx('Welcome to HarvQ v2.0 (Native App)'),
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: t.primary,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          i18n.tx(
                            'If you upgraded from v1.0.0, your previous login and saved offline passes do not carry over. Please sign in again once.',
                          ),
                          style: TextStyle(fontSize: 12, color: t.ink, height: 1.4),
                        ),
                        const SizedBox(height: 10),
                        HarvqButton(
                          label: i18n.tx('Got it'),
                          variant: HarvqButtonVariant.outline,
                          fullWidth: false,
                          onPressed: () => ref
                              .read(authControllerProvider.notifier)
                              .dismissV2UpgradeNotice(),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                ],
                HarvqCard(
                  padding: const EdgeInsets.all(20),
                  strongBorder: true,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        i18n.tx('Farmer Sign In'),
                        style: Theme.of(context).textTheme.headlineMedium,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        i18n.tx('Use your registered mobile number to receive a one-time passcode.'),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      const SizedBox(height: 18),
                      if (_error != null) ...[
                        HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
                        const SizedBox(height: 14),
                      ],
                      HarvqTextField(
                        label: i18n.tx('Mobile number'),
                        hint: '9876543211',
                        controller: _mobileCtrl,
                        enabled: !_otpSent,
                        keyboardType: TextInputType.phone,
                        maxLength: 10,
                        useMono: true,
                        prefixIcon: LucideIcons.phone,
                        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                        textInputAction: TextInputAction.done,
                      ),
                      if (_otpSent) ...[
                        const SizedBox(height: 14),
                        if (_devCode != null) ...[
                          HarvqBanner(
                            message: 'Demo OTP code: $_devCode',
                            icon: LucideIcons.keyRound,
                            isInfo: true,
                          ),
                          const SizedBox(height: 12),
                        ],
                        HarvqTextField(
                          label: i18n.tx('Enter OTP'),
                          hint: '6-digit code',
                          controller: _otpCtrl,
                          keyboardType: TextInputType.number,
                          maxLength: 6,
                          useMono: true,
                          prefixIcon: LucideIcons.shieldCheck,
                          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                        ),
                      ],
                      const SizedBox(height: 18),
                      HarvqButton(
                        label: _otpSent ? i18n.tx('Verify & Sign In') : i18n.tx('Send OTP'),
                        icon: _otpSent ? LucideIcons.logIn : LucideIcons.send,
                        loading: _loading,
                        onPressed: _otpSent ? _verifyOtp : _requestOtp,
                      ),
                      if (!_otpSent) ...[
                        const SizedBox(height: 10),
                        HarvqButton(
                          label: i18n.tx('New farmer? Register'),
                          icon: LucideIcons.userPlus,
                          variant: HarvqButtonVariant.outline,
                          onPressed: () => context.push('/farmer/register'),
                        ),
                      ],
                      if (_otpSent) ...[
                        const SizedBox(height: 10),
                        HarvqButton(
                          label: i18n.tx('Change mobile number'),
                          variant: HarvqButtonVariant.outline,
                          onPressed: _loading
                              ? null
                              : () => setState(() {
                                    _otpSent = false;
                                    _otpCtrl.clear();
                                    _devCode = null;
                                    _error = null;
                                  }),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: HarvqCard(
                        padding: const EdgeInsets.all(14),
                        onTap: () => context.go('/officer/login'),
                        child: Row(
                          children: [
                            Icon(LucideIcons.warehouse, size: 18, color: t.primary),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                i18n.tx('Officer'),
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: HarvqCard(
                        padding: const EdgeInsets.all(14),
                        onTap: () => context.go('/staff/login'),
                        child: Row(
                          children: [
                            Icon(LucideIcons.shield, size: 18, color: t.accent),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                i18n.tx('State Admin'),
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 18),
                Center(
                  child: Text(
                    'HarvQ v${AppConfig.appVersion} · SIH PS 26032',
                    style: context.monoStyle(fontSize: 11, color: t.muted),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    if (!reduceMotion) {
      body = body.animate().fadeIn(duration: 180.ms).slideY(begin: 0.02, end: 0, duration: 180.ms);
    }
    return Scaffold(body: body);
  }
}
