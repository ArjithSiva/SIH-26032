import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';

/// Farmer complaint screen with camera/gallery attachment.
/// Camera permission is requested ONLY when the user taps "Take photo".
class ReportComplaintScreen extends ConsumerStatefulWidget {
  const ReportComplaintScreen({super.key});

  @override
  ConsumerState<ReportComplaintScreen> createState() => _ReportComplaintScreenState();
}

class _ReportComplaintScreenState extends ConsumerState<ReportComplaintScreen> {
  final _messageCtrl = TextEditingController();
  final _picker = ImagePicker();

  final List<String> _categories = const [
    'Queue delay',
    'Weighing issue',
    'Quality dispute',
    'Payment delay',
    'Staff behaviour',
    'Other',
  ];

  String _category = 'Queue delay';
  List<Map<String, dynamic>> _centres = [];
  Map<String, dynamic>? _selectedCentre;
  List<Map<String, dynamic>> _history = [];
  final List<XFile> _files = [];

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
    _messageCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final farmerId = ref.read(authControllerProvider).session?.userId;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final dio = ref.read(apiClientProvider).dio;
      final centresRes = await dio.get<dynamic>('/centres');
      final centres = centresRes.data is List
          ? (centresRes.data as List)
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList()
          : <Map<String, dynamic>>[];

      List<Map<String, dynamic>> history = [];
      if (farmerId != null) {
        final hRes = await dio.get<dynamic>('/complaints/farmer/$farmerId');
        if (hRes.data is List) {
          history = (hRes.data as List)
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
        }
      }
      setState(() {
        _centres = centres;
        _selectedCentre = centres.isNotEmpty ? centres.first : null;
        _history = history;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _loading = false;
        _error = ApiClient.messageFrom(e, fallback: 'Could not load complaint form.');
      });
    }
  }

  Future<void> _pickImage(ImageSource source) async {
    setState(() => _error = null);
    try {
      final file = await _picker.pickImage(
        source: source,
        imageQuality: 75,
        maxWidth: 1280,
      );
      if (file != null) {
        setState(() => _files.add(file));
      }
    } catch (_) {
      setState(() {
        _error = source == ImageSource.camera
            ? 'Camera permission denied or unavailable. Try choosing from gallery instead.'
            : 'Could not access gallery. Please grant photo permission.';
      });
    }
  }

  Future<void> _submit() async {
    final farmerId = ref.read(authControllerProvider).session?.userId;
    if (farmerId == null || _selectedCentre == null) return;
    if (_files.isEmpty) {
      setState(() => _error = 'Please attach at least one photo as evidence.');
      return;
    }
    if (_messageCtrl.text.trim().length < 5) {
      setState(() => _error = 'Please describe the issue briefly.');
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
      _success = null;
    });
    try {
      final form = FormData.fromMap({
        'farmerId': farmerId,
        'centreId': _selectedCentre!['_id'],
        'category': _category,
        'message': _messageCtrl.text.trim(),
        'attachments': [
          for (final f in _files)
            await MultipartFile.fromFile(f.path, filename: f.name),
        ],
      });
      await ref.read(apiClientProvider).dio.post<dynamic>('/complaints', data: form);
      _messageCtrl.clear();
      setState(() {
        _files.clear();
        _success = 'Complaint submitted. Our team will review it shortly.';
      });
      await _load();
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e, fallback: 'Could not submit complaint.'));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _pickCentreSheet() async {
    final t = context.tokens;
    final picked = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      backgroundColor: t.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(t.radiusLg)),
        side: BorderSide(color: t.borderStrong, width: 1),
      ),
      builder: (ctx) => SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(ctx).height * 0.6,
          child: ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: _centres.take(80).length,
            separatorBuilder: (_, _) => const SizedBox(height: 8),
            itemBuilder: (_, idx) {
              final c = _centres[idx];
              return HarvqCard(
                padding: const EdgeInsets.all(12),
                onTap: () => Navigator.of(ctx).pop(c),
                child: Text(
                  '${c['name']} (${c['district'] ?? ''})',
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                ),
              );
            },
          ),
        ),
      ),
    );
    if (picked != null) setState(() => _selectedCentre = picked);
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);

    return Scaffold(
      appBar: AppBar(title: Text(i18n.tx('Report Complaint'))),
      body: SafeArea(
        child: _loading
            ? const Padding(
                padding: EdgeInsets.all(16),
                child: HarvqShimmerBox(height: 280, radius: 12),
              )
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_error != null) ...[
                    HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
                    const SizedBox(height: 12),
                  ],
                  if (_success != null) ...[
                    HarvqBanner(message: _success!, icon: LucideIcons.circleCheck, isInfo: true),
                    const SizedBox(height: 12),
                  ],
                  Text(i18n.tx('Procurement centre'), style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                  const SizedBox(height: 6),
                  HarvqCard(
                    strongBorder: true,
                    onTap: _pickCentreSheet,
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            _selectedCentre == null
                                ? i18n.tx('Select centre')
                                : '${_selectedCentre!['name']}',
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        Icon(LucideIcons.chevronDown, size: 18, color: t.muted),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(i18n.tx('Category'), style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: _categories.map((cat) {
                      final active = _category == cat;
                      return HarvqCard(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                        color: active ? t.primary : t.surface,
                        strongBorder: active,
                        onTap: () => setState(() => _category = cat),
                        child: Text(
                          cat,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: active ? t.surface : t.ink,
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 14),
                  HarvqTextField(
                    label: i18n.tx('Describe the issue'),
                    hint: 'Include date, token, and what happened',
                    controller: _messageCtrl,
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: HarvqButton(
                          label: i18n.tx('Take photo'),
                          icon: LucideIcons.camera,
                          variant: HarvqButtonVariant.secondary,
                          onPressed: () => _pickImage(ImageSource.camera),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: HarvqButton(
                          label: i18n.tx('Gallery'),
                          icon: LucideIcons.image,
                          variant: HarvqButtonVariant.outline,
                          onPressed: () => _pickImage(ImageSource.gallery),
                        ),
                      ),
                    ],
                  ),
                  if (_files.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: _files.asMap().entries.map((entry) {
                        return Stack(
                          children: [
                            ClipRRect(
                              borderRadius: BorderRadius.circular(t.radiusSm),
                              child: Image.file(
                                File(entry.value.path),
                                width: 72,
                                height: 72,
                                fit: BoxFit.cover,
                              ),
                            ),
                            Positioned(
                              right: 2,
                              top: 2,
                              child: GestureDetector(
                                onTap: () => setState(() => _files.removeAt(entry.key)),
                                child: Container(
                                  padding: const EdgeInsets.all(2),
                                  decoration: BoxDecoration(
                                    color: t.danger,
                                    shape: BoxShape.circle,
                                  ),
                                  child: Icon(LucideIcons.x, size: 12, color: t.surface),
                                ),
                              ),
                            ),
                          ],
                        );
                      }).toList(),
                    ),
                  ],
                  const SizedBox(height: 18),
                  HarvqButton(
                    label: i18n.tx('Submit Complaint'),
                    icon: LucideIcons.send,
                    loading: _submitting,
                    onPressed: _submit,
                  ),
                  if (_history.isNotEmpty) ...[
                    const SizedBox(height: 22),
                    Text(i18n.tx('Previous complaints'), style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: 10),
                    ..._history.map((c) {
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: HarvqCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  HarvqBadge(label: (c['status'] ?? 'open').toString().toUpperCase()),
                                  const Spacer(),
                                  Text(
                                    (c['category'] ?? '').toString(),
                                    style: Theme.of(context).textTheme.bodySmall,
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),
                              Text((c['message'] ?? '').toString(), style: const TextStyle(fontSize: 13)),
                            ],
                          ),
                        ),
                      );
                    }),
                  ],
                ],
              ),
      ),
    );
  }
}
