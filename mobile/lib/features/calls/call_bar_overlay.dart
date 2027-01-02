import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:permission_handler/permission_handler.dart';

import '../../core/theme/harvq_theme.dart';
import 'call_controller.dart';
import 'call_models.dart';

/// Persistent audio-only call bar floating above all routes so navigation
/// never drops an active LiveKit call.
class CallBarOverlay extends ConsumerWidget {
  final Widget child;
  const CallBarOverlay({super.key, required this.child});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final call = ref.watch(callControllerProvider);
    final t = context.tokens;

    return Stack(
      children: [
        child,
        if (call.isVisible)
          Positioned(
            left: 12,
            right: 12,
            bottom: 76,
            child: SafeArea(
              top: false,
              child: Material(
                color: Colors.transparent,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  decoration: BoxDecoration(
                    color: t.surface,
                    borderRadius: BorderRadius.circular(t.radiusMd),
                    border: Border.all(color: t.borderStrong, width: 1),
                    boxShadow: [
                      BoxShadow(
                        color: t.ink.withValues(alpha: 0.12),
                        blurRadius: 16,
                        offset: const Offset(0, 6),
                      ),
                    ],
                  ),
                  child: call.phase == CallPhase.error
                      ? Row(
                          children: [
                            Icon(LucideIcons.micOff, size: 18, color: t.danger),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                call.statusText,
                                style: TextStyle(fontSize: 12, color: t.danger),
                              ),
                            ),
                            if ((call.errorMessage ?? '').contains('Settings'))
                              TextButton(
                                onPressed: openAppSettings,
                                child: Text('Settings', style: TextStyle(color: t.primary, fontSize: 12)),
                              ),
                            IconButton(
                              onPressed: () =>
                                  ref.read(callControllerProvider.notifier).dismiss(),
                              icon: Icon(LucideIcons.x, size: 18, color: t.muted),
                            ),
                          ],
                        )
                      : Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(
                                    call.label ?? 'Voice call',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w700,
                                      color: t.primary,
                                    ),
                                  ),
                                  Text(
                                    call.phase == CallPhase.connected
                                        ? '${call.statusText} · ${call.formattedDuration}'
                                        : call.statusText,
                                    style: context.monoStyle(fontSize: 11, color: t.muted),
                                  ),
                                ],
                              ),
                            ),
                            _CallRoundButton(
                              icon: call.speakerOn
                                  ? LucideIcons.volume2
                                  : LucideIcons.volume1,
                              active: call.speakerOn,
                              tooltip: call.speakerOn ? 'Earpiece' : 'Speaker',
                              onTap: () =>
                                  ref.read(callControllerProvider.notifier).toggleSpeaker(),
                            ),
                            const SizedBox(width: 8),
                            _CallRoundButton(
                              icon: call.muted ? LucideIcons.micOff : LucideIcons.mic,
                              active: call.muted,
                              tooltip: call.muted ? 'Unmute' : 'Mute',
                              onTap: () =>
                                  ref.read(callControllerProvider.notifier).toggleMute(),
                            ),
                            const SizedBox(width: 8),
                            InkWell(
                              onTap: () =>
                                  ref.read(callControllerProvider.notifier).hangUp(),
                              borderRadius: BorderRadius.circular(22),
                              child: Container(
                                width: 42,
                                height: 42,
                                decoration: BoxDecoration(
                                  color: t.danger,
                                  borderRadius: BorderRadius.circular(21),
                                ),
                                child: Icon(LucideIcons.phoneOff, size: 18, color: t.surface),
                              ),
                            ),
                          ],
                        ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _CallRoundButton extends StatelessWidget {
  final IconData icon;
  final bool active;
  final String tooltip;
  final VoidCallback onTap;

  const _CallRoundButton({
    required this.icon,
    required this.active,
    required this.tooltip,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Tooltip(
      message: tooltip,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(21),
        child: Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: active ? t.primaryLight : t.bg,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(
              color: active ? t.primary : t.borderStrong,
              width: 1,
            ),
          ),
          child: Icon(icon, size: 17, color: active ? t.primary : t.ink),
        ),
      ),
    );
  }
}
