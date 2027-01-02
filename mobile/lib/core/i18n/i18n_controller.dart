import 'dart:async';
import 'dart:convert';
import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import 'locale_catalog.dart';

class I18nState {
  final String lang;
  final Map<String, String> strings;
  final Map<String, String> runtimeCache;
  final bool loading;

  const I18nState({
    this.lang = 'en',
    this.strings = const {},
    this.runtimeCache = const {},
    this.loading = false,
  });

  /// Looks up a locale key (dot-notation supported), falls back to [fallback] or [key].
  String t(String key, {String? fallback, Map<String, String>? params}) {
    var value = strings[key] ?? runtimeCache[key] ?? fallback ?? key;
    if (params != null && params.isNotEmpty) {
      params.forEach((k, v) {
        value = value.replaceAll('{$k}', v);
      });
    }
    return value;
  }

  /// Translates an English literal string via loaded locale or cached `/api/i18n/translate`.
  String tx(String englishText) {
    if (lang == 'en' || englishText.trim().isEmpty) return englishText;
    return runtimeCache[englishText] ?? englishText;
  }

  I18nState copyWith({
    String? lang,
    Map<String, String>? strings,
    Map<String, String>? runtimeCache,
    bool? loading,
  }) {
    return I18nState(
      lang: lang ?? this.lang,
      strings: strings ?? this.strings,
      runtimeCache: runtimeCache ?? this.runtimeCache,
      loading: loading ?? this.loading,
    );
  }
}

/// Loads `assets/locales/<code>.json` (synced from `frontend/src/locales/`),
/// and falls back to `POST /api/i18n/translate` for dynamic strings.
class I18nController extends StateNotifier<I18nState> {
  static const _langPrefKey = 'harvq_app_lang';
  static const _runtimeCachePrefix = 'harvq_i18n_rt_';

  final ApiClient _api;
  final Set<String> _pendingTexts = {};
  Timer? _flushTimer;

  I18nController(this._api) : super(const I18nState()) {
    _init();
  }

  Future<void> _init() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_langPrefKey) ?? 'en';
    await setLanguage(saved);
  }

  Future<void> setLanguage(String code) async {
    final valid = kSupportedLocales.any((l) => l.code == code) ? code : 'en';
    state = state.copyWith(lang: valid, loading: true);

    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_langPrefKey, valid);

    Map<String, String> flat = {};
    try {
      final raw = await rootBundle.loadString('assets/locales/$valid.json');
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        flat = flattenLocaleMap(decoded);
      }
    } catch (_) {
      // Fallback to English if a locale asset is missing.
      if (valid != 'en') {
        try {
          final raw = await rootBundle.loadString('assets/locales/en.json');
          final decoded = jsonDecode(raw);
          if (decoded is Map<String, dynamic>) {
            flat = flattenLocaleMap(decoded);
          }
        } catch (_) {}
      }
    }

    Map<String, String> rtCache = {};
    if (valid != 'en') {
      final cachedRaw = prefs.getString('$_runtimeCachePrefix$valid');
      if (cachedRaw != null) {
        try {
          final decoded = jsonDecode(cachedRaw);
          if (decoded is Map) {
            rtCache = decoded.map((k, v) => MapEntry(k.toString(), v.toString()));
          }
        } catch (_) {}
      }
    }

    state = I18nState(
      lang: valid,
      strings: flat,
      runtimeCache: rtCache,
      loading: false,
    );
  }

  /// Queues an English text for batched translation via `/api/i18n/translate`.
  void requestTranslation(String englishText) {
    final lang = state.lang;
    final text = englishText.trim();
    if (lang == 'en' || text.isEmpty) return;
    if (state.runtimeCache.containsKey(text) || _pendingTexts.contains(text)) return;
    _pendingTexts.add(text);
    _flushTimer?.cancel();
    _flushTimer = Timer(const Duration(milliseconds: 250), () => _flushTranslations(lang));
  }

  Future<void> _flushTranslations(String targetLang) async {
    if (_pendingTexts.isEmpty) return;
    final batch = _pendingTexts.take(40).toList();
    _pendingTexts.removeAll(batch);
    try {
      final res = await _api.dio.post<dynamic>(
        '/i18n/translate',
        data: {'lang': targetLang, 'texts': batch},
      );
      if (state.lang != targetLang) return;
      final data = res.data;
      final Map<String, String> additions = {};
      if (data is Map && data['translations'] is Map) {
        (data['translations'] as Map).forEach((k, v) {
          if (v != null && v.toString().isNotEmpty) {
            additions[k.toString()] = v.toString();
          }
        });
      }
      if (additions.isNotEmpty) {
        final merged = {...state.runtimeCache, ...additions};
        state = state.copyWith(runtimeCache: merged);
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString('$_runtimeCachePrefix$targetLang', jsonEncode(merged));
      }
    } catch (_) {
      // Keep English text silently when offline or Bhashini is unavailable.
    }
  }

  @override
  void dispose() {
    _flushTimer?.cancel();
    super.dispose();
  }
}

/// Flattens nested JSON locale maps into dot-notation keys.
Map<String, String> flattenLocaleMap(Map<String, dynamic> map, [String prefix = '']) {
  final out = <String, String>{};
  map.forEach((key, value) {
    final nextKey = prefix.isEmpty ? key : '$prefix.$key';
    if (value is Map<String, dynamic>) {
      out.addAll(flattenLocaleMap(value, nextKey));
    } else if (value is Map) {
      out.addAll(flattenLocaleMap(Map<String, dynamic>.from(value), nextKey));
    } else if (value != null) {
      out[nextKey] = value.toString();
    }
  });
  return out;
}

final i18nProvider = StateNotifierProvider<I18nController, I18nState>((ref) {
  return I18nController(ref.watch(apiClientProvider));
});
