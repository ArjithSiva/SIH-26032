import 'package:material_ui/material_ui.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/auth/auth_models.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/theme/harvq_widgets.dart';
import 'language_picker_sheet.dart';

class StaffLoginScreen extends ConsumerStatefulWidget {
  const StaffLoginScreen({super.key});

  @override
  ConsumerState<StaffLoginScreen> createState() => _StaffLoginScreenState();
}

class _StaffLoginScreenState extends ConsumerState<StaffLoginScreen> {
  final _userCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _userCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final username = _userCtrl.text.trim();
    final password = _passCtrl.text;
    if (username.isEmpty || password.isEmpty) {
      setState(() => _error = 'Enter both username and password.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<dynamic>(
        '/auth/staff/login',
        data: {'username': username, 'password': password},
      );
      final data = res.data;
      if (data is Map && data['token'] != null) {
        final rawProfile = data['staff'] ?? data['user'] ?? {};
        final profile = Map<String, dynamic>.from(rawProfile is Map ? rawProfile : {});
        profile['username'] ??= username;
        if (data['mustChangePassword'] == true) {
          profile['mustChangePassword'] = true;
        }
        await ref.read(authControllerProvider.notifier).login(
              data['token'].toString(),
              profile,
              UserRole.admin,
            );
        if (!mounted) return;
        if (profile['mustChangePassword'] == true) {
          context.go('/change-password');
        } else {
          context.go('/admin');
        }
      } else {
        setState(() => _error = 'Unexpected login response.');
      }
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final i18n = ref.watch(i18nProvider);
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    Widget body = SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 440),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const HarvqLogo(size: 42),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        i18n.tx('State Admin'),
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                    ),
                    const LanguageIconButton(),
                  ],
                ),
                const SizedBox(height: 18),
                HarvqCard(
                  padding: const EdgeInsets.all(20),
                  strongBorder: true,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        i18n.tx('Staff Sign In'),
                        style: Theme.of(context).textTheme.headlineMedium,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        i18n.tx('Sign in with your state administration credentials.'),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      const SizedBox(height: 18),
                      if (_error != null) ...[
                        HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
                        const SizedBox(height: 14),
                      ],
                      HarvqTextField(
                        label: i18n.tx('Username'),
                        hint: 'admin',
                        controller: _userCtrl,
                        prefixIcon: LucideIcons.userCog,
                        textInputAction: TextInputAction.next,
                      ),
                      const SizedBox(height: 14),
                      HarvqPasswordField(
                        label: i18n.tx('Password'),
                        hint: 'Enter password',
                        controller: _passCtrl,
                        textInputAction: TextInputAction.done,
                      ),
                      const SizedBox(height: 18),
                      HarvqButton(
                        label: i18n.tx('Sign In as Admin'),
                        icon: LucideIcons.shield,
                        loading: _loading,
                        onPressed: _submit,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                HarvqButton(
                  label: i18n.tx('Farmer Sign In'),
                  variant: HarvqButtonVariant.outline,
                  icon: LucideIcons.user,
                  onPressed: () => context.go('/farmer/login'),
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
