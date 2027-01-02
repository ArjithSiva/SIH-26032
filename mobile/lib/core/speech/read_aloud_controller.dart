import 'dart:convert';
import 'dart:io';

import 'package:audioplayers/audioplayers.dart';
import 'package:crypto/crypto.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:path_provider/path_provider.dart';

import '../api/api_client.dart';
import 'speech_sanitizer.dart';

class ReadAloudState {
  final String? activeId;
  final bool loading;
  final bool playing;
  final String? message;

  const ReadAloudState({
    this.activeId,
    this.loading = false,
    this.playing = false,
    this.message,
  });
}

/// Single-active playback controller:
/// 1) Runs PII sanitizer
/// 2) Checks client-side memory + bounded temp file cache (24h TTL)
/// 3) Calls Bhashini server TTS (`POST /api/voice/tts`)
/// 4) Falls back to Android native `flutter_tts`
class ReadAloudController extends StateNotifier<ReadAloudState> {
  static const _maxCacheEntries = 24;
  static const _cacheTtl = Duration(hours: 24);

  final ApiClient _api;
  final AudioPlayer _player = AudioPlayer();
  final FlutterTts _tts = FlutterTts();
  final Map<String, List<int>> _memoryCache = {};

  ReadAloudController(this._api) : super(const ReadAloudState()) {
    _player.onPlayerComplete.listen((_) {
      if (mounted) state = const ReadAloudState();
    });
    _tts.setCompletionHandler(() {
      if (mounted) state = const ReadAloudState();
    });
  }

  Future<void> toggle({
    required String id,
    required String text,
    required String lang,
  }) async {
    if (state.activeId == id && (state.playing || state.loading)) {
      await stop();
      return;
    }

    await stop();
    final safeText = SpeechSanitizer.sanitizeForSpeech(text);
    if (!SpeechSanitizer.hasSpeakableText(safeText)) {
      state = const ReadAloudState(message: 'No safe text to read aloud.');
      return;
    }

    state = ReadAloudState(activeId: id, loading: true);

    try {
      final bytes = await _fetchOrLoadCache(safeText, lang);
      if (state.activeId != id) return;
      if (bytes != null && bytes.isNotEmpty) {
        final file = await _writeTempAudio(bytes, safeText, lang);
        await _player.play(DeviceFileSource(file.path));
        state = ReadAloudState(activeId: id, playing: true);
        return;
      }
    } catch (_) {
      // Fall through to native TTS below.
    }

    // Native Android TTS fallback
    try {
      if (state.activeId != id) return;
      await _tts.setLanguage(_ttsLocale(lang));
      await _tts.speak(safeText);
      state = ReadAloudState(activeId: id, playing: true);
    } catch (_) {
      state = const ReadAloudState(
        message: 'Voice playback unavailable on this device.',
      );
    }
  }

  Future<void> stop({String? onlyIfId}) async {
    if (onlyIfId != null && state.activeId != onlyIfId) return;
    try {
      await _player.stop();
    } catch (_) {}
    try {
      await _tts.stop();
    } catch (_) {}
    if (mounted) state = const ReadAloudState();
  }

  String _cacheKey(String text, String lang) {
    final digest = sha1.convert(utf8.encode('$lang|$text'));
    return digest.toString();
  }

  Future<List<int>?> _fetchOrLoadCache(String text, String lang) async {
    final key = _cacheKey(text, lang);
    final mem = _memoryCache[key];
    if (mem != null) return mem;

    final cacheFile = await _cacheFileFor(key);
    if (await cacheFile.exists()) {
      final stat = await cacheFile.stat();
      if (DateTime.now().difference(stat.modified) < _cacheTtl) {
        final bytes = await cacheFile.readAsBytes();
        _putMemory(key, bytes);
        return bytes;
      }
      await cacheFile.delete().catchError((_) => cacheFile);
    }

    final res = await _api.dio.post<dynamic>(
      '/voice/tts',
      data: {'text': text, 'lang': lang},
    );
    final data = res.data;
    if (data is Map && data['audio'] is String && (data['audio'] as String).isNotEmpty) {
      final raw = data['audio'] as String;
      final clean = raw.contains(',') ? raw.split(',').last : raw;
      final bytes = base64Decode(clean);
      _putMemory(key, bytes);
      await cacheFile.writeAsBytes(bytes, flush: true);
      return bytes;
    }
    return null;
  }

  void _putMemory(String key, List<int> bytes) {
    if (_memoryCache.length >= _maxCacheEntries) {
      _memoryCache.remove(_memoryCache.keys.first);
    }
    _memoryCache[key] = bytes;
  }

  Future<File> _cacheFileFor(String key) async {
    final dir = await getTemporaryDirectory();
    final ttsDir = Directory('${dir.path}/harvq_tts_cache');
    if (!await ttsDir.exists()) {
      await ttsDir.create(recursive: true);
    }
    return File('${ttsDir.path}/$key.wav');
  }

  Future<File> _writeTempAudio(List<int> bytes, String text, String lang) async {
    final file = await _cacheFileFor(_cacheKey(text, lang));
    if (!await file.exists()) {
      await file.writeAsBytes(bytes, flush: true);
    }
    return file;
  }

  String _ttsLocale(String lang) {
    return switch (lang.toLowerCase()) {
      'ta' => 'ta-IN',
      'hi' => 'hi-IN',
      'te' => 'te-IN',
      'kn' => 'kn-IN',
      'ml' => 'ml-IN',
      'bn' => 'bn-IN',
      'mr' => 'mr-IN',
      'gu' => 'gu-IN',
      'pa' => 'pa-IN',
      'or' => 'or-IN',
      'ur' => 'ur-IN',
      _ => 'en-IN',
    };
  }

  @override
  void dispose() {
    _player.dispose();
    _tts.stop();
    super.dispose();
  }
}

final readAloudProvider =
    StateNotifierProvider<ReadAloudController, ReadAloudState>((ref) {
  return ReadAloudController(ref.watch(apiClientProvider));
});
