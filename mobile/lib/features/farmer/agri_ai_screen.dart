import 'dart:convert';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';

/// Native Agri AI Suite (5 tabs: Crops, Rain Risk, Photo Check, Chat, Insights).
/// Never fakes AI responses — shows honest errors with Retry when providers fail.
class AgriAiScreen extends ConsumerStatefulWidget {
  const AgriAiScreen({super.key});

  @override
  ConsumerState<AgriAiScreen> createState() => _AgriAiScreenState();
}

class _AgriAiScreenState extends ConsumerState<AgriAiScreen> {
  int _tab = 0;

  // Shared
  String get _district =>
      ref.read(authControllerProvider).session?.profile['landDistrict']?.toString() ??
      ref.read(authControllerProvider).session?.profile['district']?.toString() ??
      'Thanjavur';

  // Crops
  bool _recLoading = false;
  String? _recError;
  Map<String, dynamic>? _recResult;

  // Weather
  bool _weatherLoading = false;
  String? _weatherError;
  Map<String, dynamic>? _weatherResult;

  // Vision Photo Check
  final _picker = ImagePicker();
  XFile? _photo;
  bool _visionLoading = false;
  String? _visionError;
  Map<String, dynamic>? _visionResult;

  // Chat
  final _chatCtrl = TextEditingController();
  final List<Map<String, String>> _messages = [];
  bool _chatLoading = false;
  String? _chatError;

  // Insights
  bool _insightsLoading = false;
  String? _insightsError;
  Map<String, dynamic>? _insightsResult;

  @override
  void dispose() {
    _chatCtrl.dispose();
    super.dispose();
  }

  Future<void> _runCrops() async {
    setState(() {
      _recLoading = true;
      _recError = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<dynamic>(
        '/ai/recommend-crops',
        data: {
          'district': _district,
          'season': 'samba',
          'soilType': 'alluvial',
          'waterAvailability': 'medium',
          'lang': ref.read(i18nProvider).lang,
        },
      );
      setState(() => _recResult = res.data is Map ? Map<String, dynamic>.from(res.data as Map) : null);
    } catch (e) {
      setState(() => _recError = ApiClient.messageFrom(e, fallback: 'AI recommendation unavailable.'));
    } finally {
      if (mounted) setState(() => _recLoading = false);
    }
  }

  Future<void> _loadWeather() async {
    setState(() {
      _weatherLoading = true;
      _weatherError = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.get<dynamic>(
        '/ai/weather',
        queryParameters: {'district': _district},
      );
      setState(() => _weatherResult = res.data is Map ? Map<String, dynamic>.from(res.data as Map) : null);
    } catch (e) {
      setState(() => _weatherError = ApiClient.messageFrom(e, fallback: 'Could not load forecast.'));
    } finally {
      if (mounted) setState(() => _weatherLoading = false);
    }
  }

  Future<void> _pickPhoto(ImageSource source) async {
    setState(() {
      _visionError = null;
      _visionResult = null;
    });
    try {
      final file = await _picker.pickImage(source: source, imageQuality: 70, maxWidth: 1024);
      if (file != null) setState(() => _photo = file);
    } catch (_) {
      setState(() => _visionError = 'Camera/gallery permission denied.');
    }
  }

  Future<void> _runVision() async {
    if (_photo == null) return;
    setState(() {
      _visionLoading = true;
      _visionError = null;
    });
    try {
      final bytes = await File(_photo!.path).readAsBytes();
      final res = await ref.read(apiClientProvider).dio.post<dynamic>(
        '/ai/vision-check',
        data: {
          'imageBase64': base64Encode(bytes),
          'imageMimeType': 'image/jpeg',
          'mode': 'disease',
          'crop': 'Paddy',
          'lang': ref.read(i18nProvider).lang,
        },
      );
      setState(() => _visionResult = res.data is Map ? Map<String, dynamic>.from(res.data as Map) : null);
    } catch (e) {
      setState(() => _visionError = ApiClient.messageFrom(e, fallback: 'Photo check unavailable.'));
    } finally {
      if (mounted) setState(() => _visionLoading = false);
    }
  }

  Future<void> _sendChat() async {
    final text = _chatCtrl.text.trim();
    if (text.isEmpty) return;
    _chatCtrl.clear();
    final history = _messages.length > 6 ? _messages.sublist(_messages.length - 6) : List<Map<String, String>>.from(_messages);
    setState(() {
      _messages.add({'role': 'user', 'content': text});
      _chatLoading = true;
      _chatError = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<dynamic>(
        '/ai/chat',
        data: {
          'message': text,
          'history': history,
          'lang': ref.read(i18nProvider).lang,
          'district': _district,
        },
      );
      final reply = res.data is Map ? (res.data['reply'] ?? '').toString() : '';
      if (reply.isNotEmpty) {
        setState(() => _messages.add({'role': 'assistant', 'content': reply}));
      }
    } catch (e) {
      setState(() => _chatError = ApiClient.messageFrom(e, fallback: 'Assistant unavailable.'));
    } finally {
      if (mounted) setState(() => _chatLoading = false);
    }
  }

  Future<void> _loadInsights() async {
    setState(() {
      _insightsLoading = true;
      _insightsError = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.get<dynamic>(
        '/ai/insights',
        queryParameters: {'district': _district},
      );
      setState(() => _insightsResult = res.data is Map ? Map<String, dynamic>.from(res.data as Map) : null);
    } catch (e) {
      setState(() => _insightsError = ApiClient.messageFrom(e, fallback: 'Could not load insights.'));
    } finally {
      if (mounted) setState(() => _insightsLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    const tabs = ['Crops', 'Rain Risk', 'Photo Check', 'Chat', 'Insights'];

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(i18n.tx('Agri AI Suite'), style: Theme.of(context).textTheme.headlineMedium),
        const SizedBox(height: 6),
        const HarvqBanner(
          message: 'AI-assisted guidance — verify with your local agri officer / DPC.',
          icon: LucideIcons.sparkles,
          isInfo: true,
        ),
        const SizedBox(height: 12),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: List.generate(tabs.length, (i) {
              final active = i == _tab;
              return Padding(
                padding: const EdgeInsets.only(right: 8),
                child: HarvqCard(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  color: active ? t.primary : t.surface,
                  strongBorder: active,
                  onTap: () => setState(() => _tab = i),
                  child: Text(
                    tabs[i],
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: active ? t.surface : t.ink,
                    ),
                  ),
                ),
              );
            }),
          ),
        ),
        const SizedBox(height: 14),
        switch (_tab) {
          0 => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                HarvqButton(
                  label: 'Get Crop Recommendations ($_district)',
                  icon: LucideIcons.sprout,
                  loading: _recLoading,
                  onPressed: _runCrops,
                ),
                if (_recError != null) ...[
                  const SizedBox(height: 10),
                  HarvqBanner(message: _recError!, icon: LucideIcons.circleAlert, isError: true),
                ],
                if (_recResult != null) ...[
                  const SizedBox(height: 12),
                  HarvqCard(
                    child: Text(
                      (_recResult!['explanation'] ?? _recResult!['summary'] ?? jsonEncode(_recResult)).toString(),
                      style: const TextStyle(fontSize: 13, height: 1.45),
                    ),
                  ),
                ],
              ],
            ),
          1 => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                HarvqButton(
                  label: 'Load 16-Day Rain Risk ($_district)',
                  icon: LucideIcons.cloudRain,
                  loading: _weatherLoading,
                  onPressed: _loadWeather,
                ),
                if (_weatherError != null) ...[
                  const SizedBox(height: 10),
                  HarvqBanner(message: _weatherError!, icon: LucideIcons.circleAlert, isError: true),
                ],
                if (_weatherResult != null) ...[
                  const SizedBox(height: 12),
                  HarvqCard(
                    child: Text(
                      (_weatherResult!['summary'] ?? _weatherResult!['advisory'] ?? 'Forecast loaded.').toString(),
                      style: const TextStyle(fontSize: 13, height: 1.45),
                    ),
                  ),
                ],
              ],
            ),
          2 => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: HarvqButton(
                        label: 'Camera',
                        icon: LucideIcons.camera,
                        variant: HarvqButtonVariant.secondary,
                        onPressed: () => _pickPhoto(ImageSource.camera),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: HarvqButton(
                        label: 'Gallery',
                        icon: LucideIcons.image,
                        variant: HarvqButtonVariant.outline,
                        onPressed: () => _pickPhoto(ImageSource.gallery),
                      ),
                    ),
                  ],
                ),
                if (_photo != null) ...[
                  const SizedBox(height: 10),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(t.radiusMd),
                    child: Image.file(File(_photo!.path), height: 180, fit: BoxFit.cover),
                  ),
                  const SizedBox(height: 10),
                  HarvqButton(
                    label: 'Analyze Photo',
                    icon: LucideIcons.sparkles,
                    loading: _visionLoading,
                    onPressed: _runVision,
                  ),
                ],
                if (_visionError != null) ...[
                  const SizedBox(height: 10),
                  HarvqBanner(message: _visionError!, icon: LucideIcons.circleAlert, isError: true),
                ],
                if (_visionResult != null) ...[
                  const SizedBox(height: 12),
                  HarvqCard(
                    child: Text(
                      (_visionResult!['summary'] ?? _visionResult!['issue'] ?? jsonEncode(_visionResult)).toString(),
                      style: const TextStyle(fontSize: 13, height: 1.45),
                    ),
                  ),
                ],
              ],
            ),
          3 => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (_chatError != null) ...[
                  HarvqBanner(message: _chatError!, icon: LucideIcons.circleAlert, isError: true),
                  const SizedBox(height: 10),
                ],
                ..._messages.map((m) {
                  final isUser = m['role'] == 'user';
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: HarvqCard(
                      color: isUser ? t.primaryLight : t.surface,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            isUser ? 'You' : 'HarvQ AI',
                            style: context.monoStyle(fontSize: 11, color: t.muted),
                          ),
                          const SizedBox(height: 4),
                          Text(m['content'] ?? '', style: const TextStyle(fontSize: 13, height: 1.45)),
                        ],
                      ),
                    ),
                  );
                }),
                const SizedBox(height: 8),
                HarvqTextField(
                  label: 'Ask about crops, slots, or MSP',
                  controller: _chatCtrl,
                  hint: 'e.g. Best paddy drying tips before rain?',
                ),
                const SizedBox(height: 10),
                HarvqButton(
                  label: 'Send',
                  icon: LucideIcons.send,
                  loading: _chatLoading,
                  onPressed: _sendChat,
                ),
              ],
            ),
          _ => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                HarvqButton(
                  label: 'Load Wait & MSP Insights ($_district)',
                  icon: LucideIcons.chartColumn,
                  loading: _insightsLoading,
                  onPressed: _loadInsights,
                ),
                if (_insightsError != null) ...[
                  const SizedBox(height: 10),
                  HarvqBanner(message: _insightsError!, icon: LucideIcons.circleAlert, isError: true),
                ],
                if (_insightsResult != null) ...[
                  const SizedBox(height: 12),
                  HarvqCard(
                    child: Text(
                      (_insightsResult!['summary'] ?? jsonEncode(_insightsResult)).toString(),
                      style: const TextStyle(fontSize: 13, height: 1.45),
                    ),
                  ),
                ],
              ],
            ),
        },
      ],
    );
  }
}
