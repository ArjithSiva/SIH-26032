# HarvQ ProGuard / R8 keep rules (used when isMinifyEnabled = true).
# WebRTC / LiveKit audio calls
-keep class org.webrtc.** { *; }
-dontwarn org.webrtc.**
-keep class com.cloudwebrtc.webrtc.** { *; }

# Flutter Local Notifications (uses Gson/reflection on scheduled notifications)
-keep class com.dexterous.flutterlocalnotifications.** { *; }

# Firebase Cloud Messaging
-keep class com.google.firebase.messaging.** { *; }
-keep class io.flutter.plugins.firebase.messaging.** { *; }
