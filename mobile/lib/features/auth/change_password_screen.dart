import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/auth/auth_models.dart';
import '../../core/theme/harvq_widgets.dart';

class ChangePasswordScreen extends ConsumerStatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  ConsumerState<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends ConsumerState<ChangePasswordScreen> {
  final _currentCtrl = TextEditingController();
  final _newCtrl = TextEditingController();
  final _confirmCtrl = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _currentCtrl.dispose();
    _newCtrl.dispose();
    _confirmCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_newCtrl.text.length < 8) {
      setState(() => _error = 'New password must be at least 8 characters.');
      return;
    }
    if (_newCtrl.text != _confirmCtrl.text) {
      setState(() => _error = 'Passwords do not match.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref.read(apiClientProvider).dio.post<dynamic>(
        '/auth/change-password',
        data: {
          'currentPassword': _currentCtrl.text,
          'newPassword': _newCtrl.text,
        },
      );
      await ref.read(authControllerProvider.notifier).updateProfile({
        'mustChangePassword': false,
      });
      if (!mounted) return;
      final role = ref.read(authControllerProvider).session?.role;
      if (role == UserRole.officer) {
        context.go('/officer/dashboard');
      } else if (role == UserRole.admin) {
        context.go('/admin');
      } else {
        context.go('/farmer/home');
      }
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: HarvqCard(
                padding: const EdgeInsets.all(20),
                strongBorder: true,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      'Set a new password',
                      style: Theme.of(context).textTheme.headlineMedium,
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'For security, please replace your temporary password before continuing.',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    const SizedBox(height: 18),
                    if (_error != null) ...[
                      HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
                      const SizedBox(height: 14),
                    ],
                    HarvqPasswordField(
                      label: 'Current / temporary password',
                      controller: _currentCtrl,
                      textInputAction: TextInputAction.next,
                    ),
                    const SizedBox(height: 14),
                    HarvqPasswordField(
                      label: 'New password (min 8 chars)',
                      controller: _newCtrl,
                      textInputAction: TextInputAction.next,
                    ),
                    const SizedBox(height: 14),
                    HarvqPasswordField(
                      label: 'Confirm new password',
                      controller: _confirmCtrl,
                      textInputAction: TextInputAction.done,
                    ),
                    const SizedBox(height: 18),
                    HarvqButton(
                      label: 'Update Password',
                      icon: LucideIcons.check,
                      loading: _loading,
                      onPressed: _submit,
                    ),
                    const SizedBox(height: 10),
                    HarvqButton(
                      label: 'Sign out',
                      variant: HarvqButtonVariant.outline,
                      onPressed: () async {
                        await ref.read(authControllerProvider.notifier).logout();
                        if (context.mounted) context.go('/farmer/login');
                      },
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
