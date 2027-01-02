import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:shimmer/shimmer.dart';

import 'harvq_theme.dart';

/// HarvQ plough-Q logo inside a crisp uniform bordered container.
class HarvqLogo extends StatelessWidget {
  final double size;
  const HarvqLogo({super.key, this.size = 44});

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Container(
      width: size,
      height: size,
      padding: EdgeInsets.all(size * 0.1),
      decoration: BoxDecoration(
        color: t.primary,
        borderRadius: BorderRadius.circular(size * 0.24),
        border: Border.all(color: t.primaryDark, width: 1),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(size * 0.16),
        child: Image.asset(
          'assets/logo/harvq-logo.png',
          fit: BoxFit.contain,
          errorBuilder: (_, _, _) => Icon(
            LucideIcons.sprout,
            size: size * 0.56,
            color: t.surface,
          ),
        ),
      ),
    );
  }
}

/// Uniform 1px hairline-bordered card. Zero edge/side accent strips.
class HarvqCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color? color;
  final VoidCallback? onTap;
  final bool strongBorder;

  const HarvqCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.color,
    this.onTap,
    this.strongBorder = false,
  });

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final decoration = BoxDecoration(
      color: color ?? t.surface,
      borderRadius: BorderRadius.circular(t.radiusMd),
      border: Border.all(
        color: strongBorder ? t.borderStrong : t.border,
        width: 1,
      ),
    );

    if (onTap == null) {
      return Container(padding: padding, decoration: decoration, child: child);
    }

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(t.radiusMd),
        child: Ink(
          padding: padding,
          decoration: decoration,
          child: child,
        ),
      ),
    );
  }
}

enum HarvqButtonVariant { primary, secondary, outline, danger }

/// Themed button with tactile press scale feedback and loading indicator.
class HarvqButton extends StatefulWidget {
  final String label;
  final VoidCallback? onPressed;
  final HarvqButtonVariant variant;
  final IconData? icon;
  final bool loading;
  final bool fullWidth;

  const HarvqButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.variant = HarvqButtonVariant.primary,
    this.icon,
    this.loading = false,
    this.fullWidth = true,
  });

  @override
  State<HarvqButton> createState() => _HarvqButtonState();
}

class _HarvqButtonState extends State<HarvqButton> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final disabled = widget.onPressed == null || widget.loading;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    final (bg, fg, borderColor) = switch (widget.variant) {
      HarvqButtonVariant.primary => (t.primary, t.surface, t.primaryDark),
      HarvqButtonVariant.secondary => (t.primaryLight, t.primary, t.borderStrong),
      HarvqButtonVariant.outline => (t.surface, t.ink, t.borderStrong),
      HarvqButtonVariant.danger => (t.danger, t.surface, t.danger),
    };

    final content = Row(
      mainAxisSize: widget.fullWidth ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (widget.loading) ...[
          SizedBox(
            width: 16,
            height: 16,
            child: CircularProgressIndicator(
              strokeWidth: 2,
              color: fg,
            ),
          ),
          const SizedBox(width: 8),
        ] else if (widget.icon != null) ...[
          Icon(widget.icon, size: 17, color: fg),
          const SizedBox(width: 8),
        ],
        Flexible(
          child: Text(
            widget.label,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: fg,
            ),
          ),
        ),
      ],
    );

    return AnimatedScale(
      scale: (_pressed && !disabled && !reduceMotion) ? 0.97 : 1.0,
      duration: const Duration(milliseconds: 110),
      curve: Curves.easeOutCubic,
      child: Opacity(
        opacity: disabled ? 0.55 : 1.0,
        child: Material(
          color: bg,
          borderRadius: BorderRadius.circular(t.radiusMd),
          child: InkWell(
            onTap: disabled ? null : widget.onPressed,
            onTapDown: (_) => setState(() => _pressed = true),
            onTapUp: (_) => setState(() => _pressed = false),
            onTapCancel: () => setState(() => _pressed = false),
            borderRadius: BorderRadius.circular(t.radiusMd),
            child: Container(
              constraints: const BoxConstraints(minHeight: 48),
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(t.radiusMd),
                border: Border.all(color: borderColor, width: 1),
              ),
              child: content,
            ),
          ),
        ),
      ),
    );
  }
}

/// Themed text input using uniform 1px border (no raw default Material look).
class HarvqTextField extends StatelessWidget {
  final String label;
  final String? hint;
  final TextEditingController controller;
  final TextInputType keyboardType;
  final List<TextInputFormatter>? inputFormatters;
  final IconData? prefixIcon;
  final Widget? suffix;
  final String? errorText;
  final bool obscureText;
  final bool enabled;
  final int? maxLength;
  final ValueChanged<String>? onChanged;
  final VoidCallback? onEditingComplete;
  final TextInputAction? textInputAction;
  final bool useMono;

  const HarvqTextField({
    super.key,
    required this.label,
    required this.controller,
    this.hint,
    this.keyboardType = TextInputType.text,
    this.inputFormatters,
    this.prefixIcon,
    this.suffix,
    this.errorText,
    this.obscureText = false,
    this.enabled = true,
    this.maxLength,
    this.onChanged,
    this.onEditingComplete,
    this.textInputAction,
    this.useMono = false,
  });

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final hasError = errorText != null && errorText!.isNotEmpty;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
            color: t.ink,
          ),
        ),
        const SizedBox(height: 6),
        TextField(
          controller: controller,
          keyboardType: keyboardType,
          inputFormatters: inputFormatters,
          obscureText: obscureText,
          enabled: enabled,
          maxLength: maxLength,
          onChanged: onChanged,
          onEditingComplete: onEditingComplete,
          textInputAction: textInputAction,
          style: useMono
              ? context.monoStyle(fontSize: 15, fontWeight: FontWeight.w600)
              : TextStyle(fontSize: 15, color: t.ink),
          decoration: InputDecoration(
            counterText: '',
            hintText: hint,
            hintStyle: TextStyle(fontSize: 14, color: t.muted),
            filled: true,
            fillColor: enabled ? t.surface : t.surfaceAlt,
            contentPadding:
                const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
            prefixIcon: prefixIcon == null
                ? null
                : Icon(prefixIcon, size: 18, color: t.muted),
            suffixIcon: suffix,
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(t.radiusMd),
              borderSide: BorderSide(
                color: hasError ? t.danger : t.borderStrong,
                width: 1,
              ),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(t.radiusMd),
              borderSide: BorderSide(
                color: hasError ? t.danger : t.primary,
                width: 1.5,
              ),
            ),
            disabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(t.radiusMd),
              borderSide: BorderSide(color: t.border, width: 1),
            ),
          ),
        ),
        if (hasError) ...[
          const SizedBox(height: 5),
          Text(
            errorText!,
            style: TextStyle(fontSize: 12, color: t.danger),
          ),
        ],
      ],
    );
  }
}

/// Password field with show/hide toggle matching web `PasswordInput.jsx`.
class HarvqPasswordField extends StatefulWidget {
  final String label;
  final String? hint;
  final TextEditingController controller;
  final String? errorText;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onChanged;

  const HarvqPasswordField({
    super.key,
    required this.label,
    required this.controller,
    this.hint,
    this.errorText,
    this.textInputAction,
    this.onChanged,
  });

  @override
  State<HarvqPasswordField> createState() => _HarvqPasswordFieldState();
}

class _HarvqPasswordFieldState extends State<HarvqPasswordField> {
  bool _obscured = true;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return HarvqTextField(
      label: widget.label,
      hint: widget.hint,
      controller: widget.controller,
      prefixIcon: LucideIcons.lock,
      obscureText: _obscured,
      errorText: widget.errorText,
      textInputAction: widget.textInputAction,
      onChanged: widget.onChanged,
      suffix: IconButton(
        onPressed: () => setState(() => _obscured = !_obscured),
        tooltip: _obscured ? 'Show password' : 'Hide password',
        icon: Icon(
          _obscured ? LucideIcons.eye : LucideIcons.eyeOff,
          size: 18,
          color: t.muted,
        ),
      ),
    );
  }
}

/// Hairline-bordered badge WITHOUT any decorative circle dot.
class HarvqBadge extends StatelessWidget {
  final String label;
  final Color? background;
  final Color? foreground;
  final Color? borderColor;
  final IconData? icon;

  const HarvqBadge({
    super.key,
    required this.label,
    this.background,
    this.foreground,
    this.borderColor,
    this.icon,
  });

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final fg = foreground ?? t.primary;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: background ?? t.primaryLight,
        borderRadius: BorderRadius.circular(t.radiusSm),
        border: Border.all(color: borderColor ?? t.borderStrong, width: 1),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 13, color: fg),
            const SizedBox(width: 5),
          ],
          Text(
            label,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              letterSpacing: 0.2,
              color: fg,
            ),
          ),
        ],
      ),
    );
  }
}

/// Uniform-border alert banner (zero thick left/top accent strips).
class HarvqBanner extends StatelessWidget {
  final String message;
  final IconData icon;
  final bool isError;
  final bool isInfo;

  const HarvqBanner({
    super.key,
    required this.message,
    this.icon = LucideIcons.info,
    this.isError = false,
    this.isInfo = false,
  });

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final bg = isError
        ? t.dangerLight
        : isInfo
            ? t.primaryLight
            : t.accentLight;
    final fg = isError
        ? t.danger
        : isInfo
            ? t.primary
            : t.accent;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(t.radiusMd),
        border: Border.all(color: t.borderStrong, width: 1),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 17, color: fg),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: TextStyle(fontSize: 13, color: fg, height: 1.35),
            ),
          ),
        ],
      ),
    );
  }
}

/// Shimmer skeleton placeholder (never bare CircularProgressIndicator).
class HarvqShimmerBox extends StatelessWidget {
  final double height;
  final double? width;
  final double radius;

  const HarvqShimmerBox({
    super.key,
    this.height = 16,
    this.width,
    this.radius = 8,
  });

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Shimmer.fromColors(
      baseColor: t.surfaceAlt,
      highlightColor: t.surface,
      child: Container(
        height: height,
        width: width ?? double.infinity,
        decoration: BoxDecoration(
          color: t.surfaceAlt,
          borderRadius: BorderRadius.circular(radius),
        ),
      ),
    );
  }
}
