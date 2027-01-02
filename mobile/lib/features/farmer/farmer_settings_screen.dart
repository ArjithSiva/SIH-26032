import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import '../auth/language_picker_sheet.dart';
import '../notifications/push_controller.dart';

class FarmerSettingsScreen extends ConsumerStatefulWidget {
  const FarmerSettingsScreen({super.key});

  @override
  ConsumerState<FarmerSettingsScreen> createState() => _FarmerSettingsScreenState();
}

class _FarmerSettingsScreenState extends ConsumerState<FarmerSettingsScreen> {
  bool _sms = true;
  bool _whatsapp = true;
  bool _saving = false;
  String? _status;

  @override
  void initState() {
    super.initState();
    final prefs = ref.read(authControllerProvider).session?.profile['notificationPrefs'];
    if (prefs is Map) {
      _sms = prefs['sms'] != false;
      _whatsapp = prefs['whatsapp'] != false;
    }
  }

  Future<void> _save() async {
    final farmerId = ref.read(authControllerProvider).session?.userId;
    if (farmerId == null) return;
    setState(() {
      _saving = true;
      _status = null;
    });
    try {
      final lang = ref.read(i18nProvider).lang;
      final res = await ref.read(apiClientProvider).dio.put<dynamic>(
        '/farmers/$farmerId/preferences',
        data: {
          'preferredLanguage': lang,
          'notificationPrefs': {
            'sms': _sms,
            'whatsapp': _whatsapp,
          },
        },
      );
      if (res.data is Map) {
        await ref
            .read(authControllerProvider.notifier)
            .updateProfile(Map<String, dynamic>.from(res.data as Map));
      }
      if (mounted) setState(() => _status = 'Preferences saved.');
    } catch (e) {
      if (mounted) {
        setState(() => _status = ApiClient.messageFrom(e, fallback: 'Could not save preferences.'));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);

    return Scaffold(
      appBar: AppBar(title: Text(i18n.tx('Settings'))),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_status != null) ...[
              HarvqBanner(message: _status!, icon: LucideIcons.info, isInfo: true),
              const SizedBox(height: 12),
            ],
            HarvqCard(
              onTap: () => showLanguagePickerSheet(context, ref),
              child: Row(
                children: [
                  Icon(LucideIcons.languages, size: 20, color: t.primary),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(i18n.tx('App language'), style: const TextStyle(fontWeight: FontWeight.w600)),
                        Text(
                          i18n.lang.toUpperCase(),
                          style: context.monoStyle(fontSize: 12, color: t.muted),
                        ),
                      ],
                    ),
                  ),
                  Icon(LucideIcons.chevronRight, size: 18, color: t.muted),
                ],
              ),
            ),
            const SizedBox(height: 12),
            HarvqCard(
              child: Column(
                children: [
                  _ToggleRow(
                    title: i18n.tx('SMS alerts (simulated)'),
                    value: _sms,
                    onChanged: (v) => setState(() => _sms = v),
                  ),
                  const Divider(height: 20),
                  _ToggleRow(
                    title: i18n.tx('WhatsApp alerts (simulated)'),
                    value: _whatsapp,
                    onChanged: (v) => setState(() => _whatsapp = v),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            Builder(
              builder: (context) {
                final push = ref.watch(pushControllerProvider);
                final (msg, icon) = switch (push.availability) {
                  PushAvailability.enabled => (
                      'Push alerts are enabled on this device.',
                      LucideIcons.bellRing,
                    ),
                  PushAvailability.permanentlyDenied => (
                      'Notifications are blocked in Android Settings.',
                      LucideIcons.bellOff,
                    ),
                  PushAvailability.needsPermission || PushAvailability.denied => (
                      'Tap below to enable queue and call push alerts.',
                      LucideIcons.bell,
                    ),
                  _ => (
                      'Push notifications (FCM) are safely disabled until Firebase credentials are configured in CI/Vercel.',
                      LucideIcons.bellOff,
                    ),
                };
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    HarvqBanner(message: msg, icon: icon, isInfo: push.availability == PushAvailability.enabled),
                    if (push.availability == PushAvailability.needsPermission ||
                        push.availability == PushAvailability.denied) ...[
                      const SizedBox(height: 8),
                      HarvqButton(
                        label: 'Enable Push Alerts',
                        icon: LucideIcons.bell,
                        variant: HarvqButtonVariant.secondary,
                        onPressed: () => ref.read(pushControllerProvider.notifier).requestOptIn(),
                      ),
                    ],
                  ],
                );
              },
            ),
            const SizedBox(height: 18),
            HarvqButton(
              label: i18n.tx('Save preferences'),
              icon: LucideIcons.check,
              loading: _saving,
              onPressed: _save,
            ),
          ],
        ),
      ),
    );
  }
}

class _ToggleRow extends StatelessWidget {
  final String title;
  final bool value;
  final ValueChanged<bool> onChanged;

  const _ToggleRow({
    required this.title,
    required this.value,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return InkWell(
      onTap: () => onChanged(!value),
      borderRadius: BorderRadius.circular(t.radiusSm),
      child: Row(
        children: [
          Expanded(
            child: Text(
              title,
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
            ),
          ),
          AnimatedContainer(
            duration: const Duration(milliseconds: 140),
            width: 44,
            height: 26,
            padding: const EdgeInsets.all(3),
            decoration: BoxDecoration(
              color: value ? t.primary : t.surfaceAlt,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(
                color: value ? t.primaryDark : t.borderStrong,
                width: 1,
              ),
            ),
            child: AnimatedAlign(
              duration: const Duration(milliseconds: 140),
              alignment: value ? Alignment.centerRight : Alignment.centerLeft,
              child: Container(
                width: 18,
                height: 18,
                decoration: BoxDecoration(
                  color: value ? t.surface : t.muted,
                  borderRadius: BorderRadius.circular(9),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
