import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// HarvQ Option A — Earthy Modern Civic-Agri tokens.
/// Mirrors `frontend/src/styles/tokens.css` exactly with uniform 1px borders
/// and concentric radii (outer = inner + padding). Zero decorative dots or edge strips.
@immutable
class HarvqTokens extends ThemeExtension<HarvqTokens> {
  final Color bg;
  final Color surface;
  final Color surfaceAlt;
  final Color primary;
  final Color primaryDark;
  final Color primaryLight;
  final Color accent;
  final Color accentBright;
  final Color accentLight;
  final Color ink;
  final Color muted;
  final Color border;
  final Color borderStrong;
  final Color danger;
  final Color dangerLight;
  final Color success;
  final Color successLight;
  final double radiusSm;
  final double radiusMd;
  final double radiusLg;

  const HarvqTokens({
    required this.bg,
    required this.surface,
    required this.surfaceAlt,
    required this.primary,
    required this.primaryDark,
    required this.primaryLight,
    required this.accent,
    required this.accentBright,
    required this.accentLight,
    required this.ink,
    required this.muted,
    required this.border,
    required this.borderStrong,
    required this.danger,
    required this.dangerLight,
    required this.success,
    required this.successLight,
    required this.radiusSm,
    required this.radiusMd,
    required this.radiusLg,
  });

  static const light = HarvqTokens(
    bg: Color(0xFFFAF8F3),
    surface: Color(0xFFFFFFFF),
    surfaceAlt: Color(0xFFF2EDE2),
    primary: Color(0xFF14532D),
    primaryDark: Color(0xFF0F3F22),
    primaryLight: Color(0xFFE6F0E8),
    accent: Color(0xFFB45309),
    accentBright: Color(0xFFD97706),
    accentLight: Color(0xFFFEF3C7),
    ink: Color(0xFF1C1917),
    muted: Color(0xFF57534E),
    border: Color(0xFFDDD5C7),
    borderStrong: Color(0xFFC2B7A3),
    danger: Color(0xFF991B1B),
    dangerLight: Color(0xFFFEE2E2),
    success: Color(0xFF166534),
    successLight: Color(0xFFDCFCE7),
    radiusSm: 6,
    radiusMd: 10,
    radiusLg: 16,
  );

  @override
  HarvqTokens copyWith({
    Color? bg,
    Color? surface,
    Color? surfaceAlt,
    Color? primary,
    Color? primaryDark,
    Color? primaryLight,
    Color? accent,
    Color? accentBright,
    Color? accentLight,
    Color? ink,
    Color? muted,
    Color? border,
    Color? borderStrong,
    Color? danger,
    Color? dangerLight,
    Color? success,
    Color? successLight,
    double? radiusSm,
    double? radiusMd,
    double? radiusLg,
  }) {
    return HarvqTokens(
      bg: bg ?? this.bg,
      surface: surface ?? this.surface,
      surfaceAlt: surfaceAlt ?? this.surfaceAlt,
      primary: primary ?? this.primary,
      primaryDark: primaryDark ?? this.primaryDark,
      primaryLight: primaryLight ?? this.primaryLight,
      accent: accent ?? this.accent,
      accentBright: accentBright ?? this.accentBright,
      accentLight: accentLight ?? this.accentLight,
      ink: ink ?? this.ink,
      muted: muted ?? this.muted,
      border: border ?? this.border,
      borderStrong: borderStrong ?? this.borderStrong,
      danger: danger ?? this.danger,
      dangerLight: dangerLight ?? this.dangerLight,
      success: success ?? this.success,
      successLight: successLight ?? this.successLight,
      radiusSm: radiusSm ?? this.radiusSm,
      radiusMd: radiusMd ?? this.radiusMd,
      radiusLg: radiusLg ?? this.radiusLg,
    );
  }

  @override
  HarvqTokens lerp(ThemeExtension<HarvqTokens>? other, double t) {
    if (other is! HarvqTokens) return this;
    return HarvqTokens(
      bg: Color.lerp(bg, other.bg, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surfaceAlt: Color.lerp(surfaceAlt, other.surfaceAlt, t)!,
      primary: Color.lerp(primary, other.primary, t)!,
      primaryDark: Color.lerp(primaryDark, other.primaryDark, t)!,
      primaryLight: Color.lerp(primaryLight, other.primaryLight, t)!,
      accent: Color.lerp(accent, other.accent, t)!,
      accentBright: Color.lerp(accentBright, other.accentBright, t)!,
      accentLight: Color.lerp(accentLight, other.accentLight, t)!,
      ink: Color.lerp(ink, other.ink, t)!,
      muted: Color.lerp(muted, other.muted, t)!,
      border: Color.lerp(border, other.border, t)!,
      borderStrong: Color.lerp(borderStrong, other.borderStrong, t)!,
      danger: Color.lerp(danger, other.danger, t)!,
      dangerLight: Color.lerp(dangerLight, other.dangerLight, t)!,
      success: Color.lerp(success, other.success, t)!,
      successLight: Color.lerp(successLight, other.successLight, t)!,
      radiusSm: radiusSm,
      radiusMd: radiusMd,
      radiusLg: radiusLg,
    );
  }
}

extension HarvqThemeContext on BuildContext {
  HarvqTokens get tokens =>
      Theme.of(this).extension<HarvqTokens>() ?? HarvqTokens.light;

  TextStyle monoStyle({
    double fontSize = 13,
    FontWeight fontWeight = FontWeight.w500,
    Color? color,
    double? letterSpacing,
  }) {
    return GoogleFonts.ibmPlexMono(
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color ?? tokens.ink,
      letterSpacing: letterSpacing,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }
}

ThemeData buildHarvqTheme() {
  const t = HarvqTokens.light;
  final baseText = GoogleFonts.notoSansTextTheme().apply(
    bodyColor: t.ink,
    displayColor: t.ink,
  );

  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.light,
    scaffoldBackgroundColor: t.bg,
    colorScheme: ColorScheme.light(
      primary: t.primary,
      onPrimary: t.surface,
      secondary: t.accent,
      onSecondary: t.surface,
      surface: t.surface,
      onSurface: t.ink,
      error: t.danger,
      onError: t.surface,
      outline: t.borderStrong,
      outlineVariant: t.border,
    ),
    textTheme: baseText.copyWith(
      headlineMedium: baseText.headlineMedium?.copyWith(
        fontSize: 26,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.4,
        color: t.ink,
      ),
      titleLarge: baseText.titleLarge?.copyWith(
        fontSize: 20,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.2,
        color: t.ink,
      ),
      titleMedium: baseText.titleMedium?.copyWith(
        fontSize: 16,
        fontWeight: FontWeight.w600,
        color: t.ink,
      ),
      bodyMedium: baseText.bodyMedium?.copyWith(
        fontSize: 14,
        height: 1.45,
        color: t.ink,
      ),
      bodySmall: baseText.bodySmall?.copyWith(
        fontSize: 12,
        height: 1.4,
        color: t.muted,
      ),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: t.surface,
      foregroundColor: t.ink,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      shape: Border(bottom: BorderSide(color: t.border, width: 1)),
    ),
    dividerTheme: DividerThemeData(color: t.border, thickness: 1, space: 1),
    extensions: const [t],
  );
}
