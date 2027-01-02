import 'package:material_ui/material_ui.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/auth/auth_models.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import 'language_picker_sheet.dart';

class OfficerLoginScreen extends ConsumerStatefulWidget {
  const OfficerLoginScreen({super.key});

  @override
  ConsumerState<OfficerLoginScreen> createState() => _OfficerLoginScreenState();
}

class _OfficerLoginScreenState extends ConsumerState<OfficerLoginScreen> {
  final _passwordCtrl = TextEditingController();
  final _searchCtrl = TextEditingController();

  List<Map<String, dynamic>> _centres = [];
  Map<String, dynamic>? _selectedCentre;
  bool _loadingCentres = true;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadCentres();
  }

  @override
  void dispose() {
    _passwordCtrl.dispose();
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadCentres() async {
    setState(() {
      _loadingCentres = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.get<dynamic>('/centres');
      final list = res.data is List ? res.data as List : const [];
      setState(() {
        _centres = list.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
      });
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e, fallback: 'Could not load centres.'));
    } finally {
      if (mounted) setState(() => _loadingCentres = false);
    }
  }

  Future<void> _pickCentreSheet() async {
    _searchCtrl.clear();
    final picked = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      backgroundColor: context.tokens.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(context.tokens.radiusLg)),
        side: BorderSide(color: context.tokens.borderStrong, width: 1),
      ),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            final q = _searchCtrl.text.trim().toLowerCase();
            final filtered = _centres.where((c) {
              if (q.isEmpty) return true;
              final name = (c['name'] ?? '').toString().toLowerCase();
              final code = (c['centreCode'] ?? c['code'] ?? '').toString().toLowerCase();
              final dist = (c['district'] ?? '').toString().toLowerCase();
              return name.contains(q) || code.contains(q) || dist.contains(q);
            }).take(60).toList();

            return SafeArea(
              child: Padding(
                padding: EdgeInsets.only(
                  left: 16,
                  right: 16,
                  top: 16,
                  bottom: MediaQuery.viewInsetsOf(ctx).bottom + 16,
                ),
                child: SizedBox(
                  height: MediaQuery.sizeOf(ctx).height * 0.72,
                  child: Column(
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Select DPC Centre',
                              style: Theme.of(ctx).textTheme.titleLarge,
                            ),
                          ),
                          IconButton(
                            onPressed: () => Navigator.of(ctx).pop(),
                            icon: Icon(LucideIcons.x, color: ctx.tokens.muted),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      HarvqTextField(
                        label: 'Search name, code, or district',
                        hint: 'e.g. Thanjavur or TNJ-001',
                        controller: _searchCtrl,
                        prefixIcon: LucideIcons.search,
                        onChanged: (_) => setSheetState(() {}),
                      ),
                      const SizedBox(height: 12),
                      Expanded(
                        child: ListView.separated(
                          itemCount: filtered.length,
                          separatorBuilder: (_, _) => const SizedBox(height: 8),
                          itemBuilder: (_, idx) {
                            final c = filtered[idx];
                            final name = (c['name'] ?? 'Centre').toString();
                            final code = (c['centreCode'] ?? c['code'] ?? '').toString();
                            final dist = (c['district'] ?? '').toString();
                            return HarvqCard(
                              padding: const EdgeInsets.all(12),
                              onTap: () => Navigator.of(ctx).pop(c),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    name,
                                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '$code · $dist',
                                    style: ctx.monoStyle(fontSize: 11, color: ctx.tokens.muted),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        );
      },
    );
    if (picked != null) {
      setState(() => _selectedCentre = picked);
    }
  }

  Future<void> _submit() async {
    final centre = _selectedCentre;
    final password = _passwordCtrl.text;
    if (centre == null) {
      setState(() => _error = 'Please choose your procurement centre.');
      return;
    }
    if (password.isEmpty) {
      setState(() => _error = 'Enter your centre password.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<dynamic>(
        '/auth/officer/login',
        data: {
          'centreId': centre['_id'],
          'password': password,
        },
      );
      final data = res.data;
      if (data is Map && data['token'] != null) {
        final rawProfile = data['officer'] ?? data['user'] ?? data['staff'] ?? {};
        final profile = Map<String, dynamic>.from(rawProfile is Map ? rawProfile : {});
        profile['centreId'] ??= centre['_id'];
        profile['centreName'] ??= centre['name'];
        if (data['mustChangePassword'] == true) {
          profile['mustChangePassword'] = true;
        }
        await ref.read(authControllerProvider.notifier).login(
              data['token'].toString(),
              profile,
              UserRole.officer,
            );
        if (!mounted) return;
        if (profile['mustChangePassword'] == true) {
          context.go('/change-password');
        } else {
          context.go('/officer/dashboard');
        }
      } else {
        setState(() => _error = 'Unexpected login response.');
      }
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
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
                        i18n.tx('Officer Portal'),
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
                        i18n.tx('Centre Sign In'),
                        style: Theme.of(context).textTheme.headlineMedium,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        i18n.tx('Select your TNCSC DPC and enter the centre password.'),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      const SizedBox(height: 18),
                      if (_error != null) ...[
                        HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
                        const SizedBox(height: 14),
                      ],
                      Text(
                        i18n.tx('Procurement centre'),
                        style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: t.ink),
                      ),
                      const SizedBox(height: 6),
                      if (_loadingCentres)
                        const HarvqShimmerBox(height: 50, radius: 10)
                      else
                        HarvqCard(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                          strongBorder: true,
                          onTap: _pickCentreSheet,
                          child: Row(
                            children: [
                              Icon(LucideIcons.warehouse, size: 18, color: t.muted),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  _selectedCentre == null
                                      ? i18n.tx('Tap to choose centre')
                                      : '${_selectedCentre!['name']} (${_selectedCentre!['centreCode'] ?? _selectedCentre!['district'] ?? ''})',
                                  style: TextStyle(
                                    fontSize: 14,
                                    color: _selectedCentre == null ? t.muted : t.ink,
                                  ),
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              Icon(LucideIcons.chevronDown, size: 18, color: t.muted),
                            ],
                          ),
                        ),
                      const SizedBox(height: 14),
                      HarvqPasswordField(
                        label: i18n.tx('Centre password'),
                        hint: 'Enter password',
                        controller: _passwordCtrl,
                        textInputAction: TextInputAction.done,
                      ),
                      const SizedBox(height: 18),
                      HarvqButton(
                        label: i18n.tx('Sign In as Officer'),
                        icon: LucideIcons.logIn,
                        loading: _submitting,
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
