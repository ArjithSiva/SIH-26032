import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/i18n/i18n_controller.dart';
import '../../core/i18n/locale_catalog.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';

Future<void> showLanguagePickerSheet(BuildContext context, WidgetRef ref) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: context.tokens.surface,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(context.tokens.radiusLg)),
      side: BorderSide(color: context.tokens.borderStrong, width: 1),
    ),
    builder: (ctx) => const _LanguageSheetBody(),
  );
}

class _LanguageSheetBody extends ConsumerStatefulWidget {
  const _LanguageSheetBody();

  @override
  ConsumerState<_LanguageSheetBody> createState() => _LanguageSheetBodyState();
}

class _LanguageSheetBodyState extends ConsumerState<_LanguageSheetBody> {
  final _searchCtrl = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final filtered = kSupportedLocales.where((l) {
      if (_query.isEmpty) return true;
      final q = _query.toLowerCase();
      return l.englishName.toLowerCase().contains(q) ||
          l.nativeName.toLowerCase().contains(q) ||
          l.code.toLowerCase().contains(q);
    }).toList();

    return SafeArea(
      child: Padding(
        padding: EdgeInsets.only(
          left: 16,
          right: 16,
          top: 16,
          bottom: MediaQuery.viewInsetsOf(context).bottom + 16,
        ),
        child: SizedBox(
          height: MediaQuery.sizeOf(context).height * 0.68,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      i18n.tx('Choose language'),
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    icon: Icon(LucideIcons.x, color: t.muted),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              HarvqTextField(
                label: i18n.tx('Search languages'),
                hint: 'Tamil, Hindi, English...',
                controller: _searchCtrl,
                prefixIcon: LucideIcons.search,
                onChanged: (v) => setState(() => _query = v.trim()),
              ),
              const SizedBox(height: 12),
              Expanded(
                child: ListView.separated(
                  itemCount: filtered.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (_, idx) {
                    final item = filtered[idx];
                    final active = item.code == i18n.lang;
                    return HarvqCard(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      color: active ? t.primaryLight : t.surface,
                      strongBorder: active,
                      onTap: () {
                        ref.read(i18nProvider.notifier).setLanguage(item.code);
                        Navigator.of(context).pop();
                      },
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  item.nativeName,
                                  style: TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w600,
                                    color: active ? t.primary : t.ink,
                                  ),
                                ),
                                Text(
                                  '${item.englishName} · ${item.code.toUpperCase()}',
                                  style: context.monoStyle(fontSize: 11, color: t.muted),
                                ),
                              ],
                            ),
                          ),
                          if (active)
                            Icon(LucideIcons.check, size: 18, color: t.primary),
                        ],
                      ),
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Top header language icon button reused across auth screens.
class LanguageIconButton extends ConsumerWidget {
  const LanguageIconButton({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tokens;
    final lang = ref.watch(i18nProvider).lang.toUpperCase();
    return InkWell(
      onTap: () => showLanguagePickerSheet(context, ref),
      borderRadius: BorderRadius.circular(t.radiusMd),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        decoration: BoxDecoration(
          color: t.surface,
          borderRadius: BorderRadius.circular(t.radiusMd),
          border: Border.all(color: t.borderStrong, width: 1),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(LucideIcons.languages, size: 16, color: t.primary),
            const SizedBox(width: 6),
            Text(lang, style: context.monoStyle(fontSize: 12, fontWeight: FontWeight.w600)),
          ],
        ),
      ),
    );
  }
}
