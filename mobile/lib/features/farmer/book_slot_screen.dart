import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/offline/booking_state.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';
import 'farmer_data_provider.dart';

class BookSlotScreen extends ConsumerStatefulWidget {
  const BookSlotScreen({super.key});

  @override
  ConsumerState<BookSlotScreen> createState() => _BookSlotScreenState();
}

class _BookSlotScreenState extends ConsumerState<BookSlotScreen> {
  String? _crop;
  int _bags = 20;
  String _date = BookingState.todayIST(offsetDays: 1);

  bool _loadingSlots = false;
  bool _submitting = false;
  String? _error;

  List<Map<String, dynamic>> _recommendations = [];
  Map<String, dynamic>? _selectedCentre;
  Map<String, dynamic>? _selectedSlot;

  bool _useSavedBank = true;
  final _holderCtrl = TextEditingController();
  final _bankCtrl = TextEditingController();
  final _acctCtrl = TextEditingController();
  final _confirmAcctCtrl = TextEditingController();
  final _ifscCtrl = TextEditingController();

  @override
  void dispose() {
    _holderCtrl.dispose();
    _bankCtrl.dispose();
    _acctCtrl.dispose();
    _confirmAcctCtrl.dispose();
    _ifscCtrl.dispose();
    super.dispose();
  }

  Future<void> _fetchRecommendations() async {
    if (_crop == null) return;
    final profile = ref.read(authControllerProvider).session?.profile ?? {};
    final pincode = profile['pincode']?.toString();
    final district = profile['landDistrict']?.toString() ?? profile['district']?.toString();

    setState(() {
      _loadingSlots = true;
      _error = null;
      _selectedCentre = null;
      _selectedSlot = null;
    });

    try {
      final dio = ref.read(apiClientProvider).dio;
      var res = await dio.get<dynamic>(
        '/centres/recommendations',
        queryParameters: {
          'date': _date,
          'crop': _crop,
          'quantity': _bags,
          if (pincode != null && pincode.isNotEmpty) 'pincode': pincode,
          if (district != null && district.isNotEmpty) 'district': district,
        },
      );
      var list = res.data is List ? res.data as List : const [];
      if (list.isEmpty) {
        res = await dio.get<dynamic>(
          '/centres/recommendations',
          queryParameters: {'date': _date, 'crop': _crop, 'quantity': _bags},
        );
        list = res.data is List ? res.data as List : const [];
      }
      final mapped = list
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
      setState(() {
        _recommendations = mapped;
        if (mapped.isNotEmpty) {
          _selectedCentre = mapped.first['centre'] is Map
              ? Map<String, dynamic>.from(mapped.first['centre'] as Map)
              : null;
          _selectedSlot = mapped.first['bestSlot'] is Map
              ? Map<String, dynamic>.from(mapped.first['bestSlot'] as Map)
              : null;
        }
      });
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e, fallback: 'Could not load available slots.'));
    } finally {
      if (mounted) setState(() => _loadingSlots = false);
    }
  }

  Future<void> _pickDateSheet() async {
    final t = context.tokens;
    final days = List.generate(30, (i) {
      final iso = BookingState.todayIST(offsetDays: i);
      final dt = DateTime.tryParse(iso);
      return (iso: iso, label: dt != null ? DateFormat('EEE, d MMM').format(dt) : iso);
    });

    final picked = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: t.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(t.radiusLg)),
        side: BorderSide(color: t.borderStrong, width: 1),
      ),
      builder: (ctx) => SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(ctx).height * 0.62,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Select Procurement Date',
                        style: Theme.of(ctx).textTheme.titleLarge,
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.of(ctx).pop(),
                      icon: Icon(LucideIcons.x, color: t.muted),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Expanded(
                  child: GridView.builder(
                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 3,
                      mainAxisSpacing: 8,
                      crossAxisSpacing: 8,
                      childAspectRatio: 1.9,
                    ),
                    itemCount: days.length,
                    itemBuilder: (_, idx) {
                      final d = days[idx];
                      final active = d.iso == _date;
                      return HarvqCard(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
                        color: active ? t.primary : t.surface,
                        strongBorder: active,
                        onTap: () => Navigator.of(ctx).pop(d.iso),
                        child: Center(
                          child: Text(
                            d.label,
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: active ? t.surface : t.ink,
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    if (picked != null && picked != _date) {
      setState(() => _date = picked);
      await _fetchRecommendations();
    }
  }

  Future<void> _confirmBooking() async {
    final session = ref.read(authControllerProvider).session;
    final farmerId = session?.userId;
    if (farmerId == null || _crop == null || _selectedSlot == null) return;

    final savedBank = session?.profile['bankDetails'];
    final hasSavedBank = savedBank is Map && (savedBank['accountNumber']?.toString().isNotEmpty ?? false);

    Map<String, dynamic>? bankPayload;
    if (!_useSavedBank || !hasSavedBank) {
      if (_holderCtrl.text.trim().isEmpty ||
          _bankCtrl.text.trim().isEmpty ||
          _ifscCtrl.text.trim().isEmpty ||
          _acctCtrl.text.trim().isEmpty ||
          _acctCtrl.text.trim() != _confirmAcctCtrl.text.trim()) {
        setState(() => _error = 'Please complete matching bank details.');
        return;
      }
      bankPayload = {
        'accountHolderName': _holderCtrl.text.trim(),
        'bankName': _bankCtrl.text.trim(),
        'accountNumber': _acctCtrl.text.trim(),
        'ifscCode': _ifscCtrl.text.trim().toUpperCase(),
      };
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      final res = await ref.read(apiClientProvider).dio.post<dynamic>(
        '/bookings',
        data: {
          'farmerId': farmerId,
          'slotId': _selectedSlot!['_id'],
          'crop': _crop,
          'plannedQuantity': _bags,
          'bankDetails': ?bankPayload,
          'channel': 'android',
        },
      );
      final data = res.data;
      await ref.read(farmerBookingsProvider.notifier).load();
      if (!mounted) return;
      if (data is Map && data['token'] != null) {
        context.push('/farmer/track/${data['token']}');
      } else {
        setState(() => _error = 'Booking created, check My Bookings.');
      }
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e, fallback: 'Booking failed.'));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);
    final ratesAsync = ref.watch(cropRatesProvider);
    final profile = ref.watch(authControllerProvider).session?.profile ?? {};
    final savedBank = profile['bankDetails'];
    final hasSavedBank =
        savedBank is Map && (savedBank['accountNumber']?.toString().isNotEmpty ?? false);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          i18n.tx('Book Procurement Slot'),
          style: Theme.of(context).textTheme.headlineMedium,
        ),
        const SizedBox(height: 4),
        Text(
          i18n.tx('Choose your crop, bags, and date to see recommended DPC slots.'),
          style: Theme.of(context).textTheme.bodySmall,
        ),
        const SizedBox(height: 16),

        if (_error != null) ...[
          HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
          const SizedBox(height: 12),
        ],

        // Step 1: Crop selection
        Text(i18n.tx('1. Select Crop'), style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 8),
        ratesAsync.when(
          loading: () => const HarvqShimmerBox(height: 54, radius: 10),
          error: (_, _) => HarvqBanner(
            message: i18n.tx('Could not load crop rates.'),
            icon: LucideIcons.circleAlert,
            isError: true,
          ),
          data: (rates) {
            final selectedRate = rates.cast<Map<String, dynamic>?>().firstWhere(
                  (r) => r?['crop']?.toString() == _crop,
                  orElse: () => null,
                );
            final ratePerUnit =
                num.tryParse(selectedRate?['ratePerUnit']?.toString() ?? '') ??
                    num.tryParse(selectedRate?['mspRate']?.toString() ?? '') ??
                    0;
            final estimate = ratePerUnit * _bags;

            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: rates.map((r) {
                    final name = (r['crop'] ?? '').toString();
                    final price = r['ratePerUnit'] ?? r['mspRate'] ?? '';
                    final active = _crop == name;
                    return HarvqCard(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      color: active ? t.primary : t.surface,
                      strongBorder: active,
                      onTap: () {
                        setState(() => _crop = name);
                        _fetchRecommendations();
                      },
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            name,
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              color: active ? t.surface : t.ink,
                            ),
                          ),
                          if (price.toString().isNotEmpty)
                            Text(
                              '₹$price / ${r['unit'] ?? 'bag'}',
                              style: context.monoStyle(
                                fontSize: 11,
                                color: active ? t.surface : t.muted,
                              ),
                            ),
                        ],
                      ),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 16),

                // Step 2: Quantity & Date
                Text(
                  i18n.tx('2. Quantity & Date'),
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: HarvqCard(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            IconButton(
                              onPressed: _bags > 1
                                  ? () => setState(() => _bags--)
                                  : null,
                              icon: Icon(LucideIcons.minus, size: 18, color: t.ink),
                            ),
                            Column(
                              children: [
                                Text(
                                  '$_bags',
                                  style: context.monoStyle(
                                    fontSize: 18,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                Text(i18n.tx('bags'), style: Theme.of(context).textTheme.bodySmall),
                              ],
                            ),
                            IconButton(
                              onPressed: () => setState(() => _bags++),
                              icon: Icon(LucideIcons.plus, size: 18, color: t.ink),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: HarvqCard(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 16),
                        strongBorder: true,
                        onTap: _pickDateSheet,
                        child: Row(
                          children: [
                            Icon(LucideIcons.calendar, size: 18, color: t.primary),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                _date,
                                style: context.monoStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
                if (estimate > 0) ...[
                  const SizedBox(height: 10),
                  HarvqBanner(
                    message:
                        '${i18n.tx('Estimated MSP payout')}: ₹${NumberFormat('#,##0').format(estimate)}',
                    icon: LucideIcons.indianRupee,
                    isInfo: true,
                  ),
                ],
              ],
            );
          },
        ),

        const SizedBox(height: 18),

        // Step 3: Recommended Centres & Slots
        Row(
          children: [
            Expanded(
              child: Text(
                i18n.tx('3. Centre & Slot'),
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ),
            if (_crop != null)
              TextButton(
                onPressed: _loadingSlots ? null : _fetchRecommendations,
                child: Text(i18n.tx('Refresh'), style: TextStyle(color: t.primary)),
              ),
          ],
        ),
        const SizedBox(height: 8),
        if (_loadingSlots)
          const HarvqShimmerBox(height: 92, radius: 10)
        else if (_crop == null)
          HarvqCard(
            child: Text(
              i18n.tx('Pick a crop above to see available DPC slots.'),
              style: TextStyle(color: t.muted, fontSize: 13),
            ),
          )
        else if (_recommendations.isEmpty)
          HarvqCard(
            child: Text(
              i18n.tx('No slots available for this date/crop. Try another date.'),
              style: TextStyle(color: t.muted, fontSize: 13),
            ),
          )
        else
          Column(
            children: _recommendations.take(6).map((rec) {
              final centre = rec['centre'] is Map
                  ? Map<String, dynamic>.from(rec['centre'] as Map)
                  : <String, dynamic>{};
              final slot = rec['bestSlot'] is Map
                  ? Map<String, dynamic>.from(rec['bestSlot'] as Map)
                  : null;
              final selected = slot != null && _selectedSlot?['_id'] == slot['_id'];
              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: HarvqCard(
                  color: selected ? t.primaryLight : t.surface,
                  strongBorder: selected,
                  onTap: slot == null
                      ? null
                      : () => setState(() {
                            _selectedCentre = centre;
                            _selectedSlot = slot;
                          }),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              (centre['name'] ?? 'TNCSC DPC').toString(),
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '${centre['district'] ?? ''} · ${centre['centreCode'] ?? ''}',
                              style: context.monoStyle(fontSize: 11, color: t.muted),
                            ),
                            if (slot != null) ...[
                              const SizedBox(height: 6),
                              Text(
                                '${slot['startTime'] ?? ''}–${slot['endTime'] ?? ''}',
                                style: context.monoStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: t.primary,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      if (selected)
                        Icon(LucideIcons.circleCheck, size: 22, color: t.primary),
                    ],
                  ),
                ),
              );
            }).toList(),
          ),

        const SizedBox(height: 18),

        // Step 4: Bank Details
        Text(
          i18n.tx('4. Bank Details for DBT'),
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 8),
        if (hasSavedBank) ...[
          Row(
            children: [
              Expanded(
                child: HarvqCard(
                  padding: const EdgeInsets.all(12),
                  color: _useSavedBank ? t.primaryLight : t.surface,
                  strongBorder: _useSavedBank,
                  onTap: () => setState(() => _useSavedBank = true),
                  child: Text(
                    i18n.tx('Use saved bank'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: HarvqCard(
                  padding: const EdgeInsets.all(12),
                  color: !_useSavedBank ? t.primaryLight : t.surface,
                  strongBorder: !_useSavedBank,
                  onTap: () => setState(() => _useSavedBank = false),
                  child: Text(
                    i18n.tx('Enter new'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
        ],
        if (!hasSavedBank || !_useSavedBank)
          HarvqCard(
            child: Column(
              children: [
                HarvqTextField(
                  label: i18n.tx('Account holder name'),
                  controller: _holderCtrl,
                ),
                const SizedBox(height: 10),
                HarvqTextField(
                  label: i18n.tx('Bank name'),
                  controller: _bankCtrl,
                ),
                const SizedBox(height: 10),
                HarvqTextField(
                  label: i18n.tx('Account number'),
                  controller: _acctCtrl,
                  keyboardType: TextInputType.number,
                  useMono: true,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                ),
                const SizedBox(height: 10),
                HarvqTextField(
                  label: i18n.tx('Confirm account number'),
                  controller: _confirmAcctCtrl,
                  keyboardType: TextInputType.number,
                  useMono: true,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                ),
                const SizedBox(height: 10),
                HarvqTextField(
                  label: i18n.tx('IFSC code'),
                  controller: _ifscCtrl,
                  useMono: true,
                ),
              ],
            ),
          ),

        const SizedBox(height: 20),
        HarvqButton(
          label: _selectedCentre == null
              ? i18n.tx('Confirm Booking')
              : '${i18n.tx('Confirm Slot')} · ${_selectedCentre!['centreCode'] ?? ''}',
          icon: LucideIcons.check,
          loading: _submitting,
          onPressed: (_crop != null && _selectedSlot != null) ? _confirmBooking : null,
        ),
        const SizedBox(height: 16),
      ],
    );
  }
}
