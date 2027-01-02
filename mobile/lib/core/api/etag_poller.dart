import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/widgets.dart';

/// ETag-aware foreground poller matching web `useLiveQueue` / `useLiveNotifications`.
/// Automatically pauses when the app moves out of foreground.
class EtagPoller with WidgetsBindingObserver {
  final Dio _dio;
  final String path;
  final Map<String, dynamic>? queryParameters;
  final Duration interval;
  final void Function(dynamic data) onData;
  final void Function(Object error)? onError;

  Timer? _timer;
  String? _etag;
  bool _running = false;
  bool _inFlight = false;
  bool _foreground = true;

  EtagPoller({
    required Dio dio,
    required this.path,
    required this.onData,
    this.queryParameters,
    this.interval = const Duration(seconds: 8),
    this.onError,
  }) : _dio = dio;

  void start() {
    if (_running) return;
    _running = true;
    WidgetsBinding.instance.addObserver(this);
    _poll();
    _timer = Timer.periodic(interval, (_) {
      if (_foreground) _poll();
    });
  }

  void stop() {
    _running = false;
    _timer?.cancel();
    _timer = null;
    WidgetsBinding.instance.removeObserver(this);
  }

  Future<void> refreshNow() => _poll(force: true);

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground && _running) {
      _poll();
    }
  }

  Future<void> _poll({bool force = false}) async {
    if (_inFlight) return;
    _inFlight = true;
    try {
      final headers = <String, dynamic>{};
      if (!force && _etag != null) {
        headers['If-None-Match'] = _etag;
      }
      final res = await _dio.get<dynamic>(
        path,
        queryParameters: queryParameters,
        options: Options(
          headers: headers,
          validateStatus: (status) => status != null && (status == 304 || (status >= 200 && status < 300)),
        ),
      );
      if (res.statusCode == 304) return;
      final newEtag = res.headers.value('etag');
      if (newEtag != null && newEtag.isNotEmpty) {
        _etag = newEtag;
      }
      onData(res.data);
    } catch (e) {
      onError?.call(e);
    } finally {
      _inFlight = false;
    }
  }
}
