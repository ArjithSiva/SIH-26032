class AppConfig {
  static const String appName = 'HarvQ';
  static const String appSubtitle = 'DPC Smart Procurement Queue System';
  static const String appVersion = '2.0.0';
  static const int versionCode = 20000;

  /// Override via `--dart-define=API_BASE_URL=http://10.0.2.2:5000/api` for local testing.
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://backend-pink-delta-50.vercel.app/api',
  );

  /// Feature flag: FCM push stays disabled gracefully until Firebase config is added in Phase 6.
  static const bool pushEnabled = false;
}
