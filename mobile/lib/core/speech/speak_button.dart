import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../i18n/i18n_controller.dart';
import '../theme/harvq_theme.dart';
import 'read_aloud_controller.dart';
import 'speech_sanitizer.dart';

/// Inline Option A SpeakButton (farmer screens only).
/// Hides completely if no safe text remains after PII removal.
class SpeakButton extends ConsumerStatefulWidget {
  final String id;
  final String text;
  final String? label;

  const SpeakButton({
    super.key,
    required this.id,
    required this.text,
    this.label,
  });

  @override
  ConsumerState<SpeakButton> createState() => _SpeakButtonState();
}

class _SpeakButtonState extends ConsumerState<SpeakButton> {
  @override
  void dispose() {
    ref.read(readAloudProvider.notifier).stop(onlyIfId: widget.id);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!SpeechSanitizer.hasSpeakableText(widget.text)) {
      return const SizedBox.shrink();
    }

    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final playback = ref.watch(readAloudProvider);
    final isActive = playback.activeId == widget.id;
    final isLoading = isActive && playback.loading;
    final isPlaying = isActive && playback.playing;

    return InkWell(
      onTap: () => ref.read(readAloudProvider.notifier).toggle(
            id: widget.id,
            text: widget.text,
            lang: i18n.lang,
          ),
      borderRadius: BorderRadius.circular(t.radiusSm),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: isActive ? t.primaryLight : t.surface,
          borderRadius: BorderRadius.circular(t.radiusSm),
          border: Border.all(
            color: isActive ? t.primary : t.borderStrong,
            width: 1,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              isPlaying
                  ? LucideIcons.square
                  : isLoading
                      ? LucideIcons.loaderCircle
                      : LucideIcons.volume2,
              size: 14,
              color: isActive ? t.primary : t.ink,
            ),
            const SizedBox(width: 5),
            Text(
              isPlaying
                  ? i18n.tx('Stop')
                  : isLoading
                      ? i18n.tx('Loading')
                      : (widget.label ?? i18n.tx('Listen')),
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: isActive ? t.primary : t.ink,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
