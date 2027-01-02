import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/i18n/i18n_controller.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';

/// Statewide TNCSC DPC map using OpenStreetMap tiles (no WebView, no API key).
/// Location permission is requested ONLY when the user taps "Nearest (GPS)".
class CentreMapScreen extends ConsumerStatefulWidget {
  const CentreMapScreen({super.key});

  @override
  ConsumerState<CentreMapScreen> createState() => _CentreMapScreenState();
}

class _CentreMapScreenState extends ConsumerState<CentreMapScreen> {
  final MapController _mapCtrl = MapController();
  List<Map<String, dynamic>> _centres = [];
  List<Map<String, dynamic>> _nearest = [];
  List<String> _districts = [];
  String? _selectedDistrict;
  LatLng? _userLocation;
  bool _loading = true;
  bool _locating = false;
  String? _error;
  String? _gpsNotice;

  static const _tnCenter = LatLng(10.8505, 78.6928);

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final dio = ref.read(apiClientProvider).dio;
      final results = await Future.wait([
        dio.get<dynamic>(
          '/centres',
          queryParameters: {
            if (_selectedDistrict != null) 'district': _selectedDistrict,
          },
        ),
        dio.get<dynamic>('/centres/districts'),
      ]);
      final rawCentres = results[0].data is List ? results[0].data as List : const [];
      final rawDistricts = results[1].data is List ? results[1].data as List : const [];
      setState(() {
        _centres = rawCentres
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _districts = rawDistricts.map((e) => e.toString()).toList()..sort();
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _loading = false;
        _error = ApiClient.messageFrom(e, fallback: 'Could not load DPC map data.');
      });
    }
  }

  LatLng? _latLngOf(Map<String, dynamic> c) {
    final loc = c['location'];
    if (loc is Map && loc['coordinates'] is List) {
      final coords = loc['coordinates'] as List;
      if (coords.length >= 2) {
        final lng = double.tryParse(coords[0].toString());
        final lat = double.tryParse(coords[1].toString());
        if (lat != null && lng != null && lat != 0 && lng != 0) {
          return LatLng(lat, lng);
        }
      }
    }
    final lat = double.tryParse(c['latitude']?.toString() ?? c['lat']?.toString() ?? '');
    final lng = double.tryParse(c['longitude']?.toString() ?? c['lng']?.toString() ?? '');
    if (lat != null && lng != null && lat != 0 && lng != 0) {
      return LatLng(lat, lng);
    }
    return null;
  }

  /// Requests location permission strictly on user tap and handles denial cleanly.
  Future<void> _findNearestByGps() async {
    setState(() {
      _locating = true;
      _gpsNotice = null;
    });
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        setState(() {
          _gpsNotice = 'Location services are off. Turn on GPS or filter by district instead.';
        });
        return;
      }

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied) {
        setState(() {
          _gpsNotice = 'Location permission denied. You can still browse by district.';
        });
        return;
      }
      if (permission == LocationPermission.deniedForever) {
        setState(() {
          _gpsNotice =
              'Location permission permanently denied. Enable it in Android Settings or filter by district.';
        });
        return;
      }

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: Duration(seconds: 12),
        ),
      );
      final userLatLng = LatLng(pos.latitude, pos.longitude);
      setState(() => _userLocation = userLatLng);
      _mapCtrl.move(userLatLng, 10.5);

      final res = await ref.read(apiClientProvider).dio.get<dynamic>(
        '/centres/nearest',
        queryParameters: {
          'lat': pos.latitude,
          'lng': pos.longitude,
          'limit': 5,
        },
      );
      final list = res.data is List ? res.data as List : const [];
      setState(() {
        _nearest = list
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      });
    } catch (e) {
      setState(() {
        _gpsNotice = ApiClient.messageFrom(e, fallback: 'Could not get current location.');
      });
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  Future<void> _pickDistrictSheet() async {
    final t = context.tokens;
    final picked = await showModalBottomSheet<String?>(
      context: context,
      isScrollControlled: true,
      backgroundColor: t.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(t.radiusLg)),
        side: BorderSide(color: t.borderStrong, width: 1),
      ),
      builder: (ctx) => SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(ctx).height * 0.65,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text('Filter by District', style: Theme.of(ctx).textTheme.titleLarge),
                    ),
                    TextButton(
                      onPressed: () => Navigator.of(ctx).pop(''),
                      child: Text('All', style: TextStyle(color: t.primary)),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Expanded(
                  child: ListView.separated(
                    itemCount: _districts.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 6),
                    itemBuilder: (_, idx) {
                      final d = _districts[idx];
                      final active = d == _selectedDistrict;
                      return HarvqCard(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                        color: active ? t.primaryLight : t.surface,
                        strongBorder: active,
                        onTap: () => Navigator.of(ctx).pop(d),
                        child: Text(
                          d,
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: active ? FontWeight.w700 : FontWeight.w500,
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
    if (picked != null) {
      setState(() => _selectedDistrict = picked.isEmpty ? null : picked);
      await _loadData();
    }
  }

  void _showCentreDetails(Map<String, dynamic> c) {
    final t = context.tokens;
    final auth = ref.read(authControllerProvider);
    final farmerId = auth.session?.userId;
    final centreId = c['_id']?.toString();
    final crops = c['acceptedCrops'] is List
        ? (c['acceptedCrops'] as List).join(', ')
        : 'Paddy';

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: t.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(t.radiusLg)),
        side: BorderSide(color: t.borderStrong, width: 1),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              HarvqBadge(label: (c['centreCode'] ?? 'DPC').toString()),
              const SizedBox(height: 8),
              Text(
                (c['name'] ?? 'TNCSC DPC').toString(),
                style: Theme.of(ctx).textTheme.titleLarge,
              ),
              const SizedBox(height: 4),
              Text(
                '${c['taluk'] ?? ''}, ${c['district'] ?? ''}',
                style: Theme.of(ctx).textTheme.bodySmall,
              ),
              const SizedBox(height: 10),
              Text('Crops: $crops', style: const TextStyle(fontSize: 13)),
              if (c['distanceKm'] != null)
                Text(
                  'Distance: ${c['distanceKm']} km away',
                  style: ctx.monoStyle(fontSize: 12, color: t.primary),
                ),
              const SizedBox(height: 14),
              if (farmerId != null && centreId != null)
                HarvqButton(
                  label: 'Save as preferred centre',
                  icon: LucideIcons.bookmark,
                  onPressed: () async {
                    final current = List<String>.from(
                      (auth.session?.profile['preferredCentres'] is List
                              ? auth.session!.profile['preferredCentres'] as List
                              : const [])
                          .map((e) => e is Map ? e['_id'].toString() : e.toString()),
                    );
                    if (!current.contains(centreId)) current.add(centreId);
                    try {
                      await ref.read(apiClientProvider).dio.put<dynamic>(
                        '/farmers/$farmerId/preferred-centres',
                        data: {'centreIds': current},
                      );
                      if (ctx.mounted) Navigator.of(ctx).pop();
                    } catch (_) {}
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final i18n = ref.watch(i18nProvider);

    final markers = <Marker>[];
    for (final c in _centres) {
      final pos = _latLngOf(c);
      if (pos == null) continue;
      markers.add(
        Marker(
          point: pos,
          width: 30,
          height: 30,
          child: GestureDetector(
            onTap: () => _showCentreDetails(c),
            child: Container(
              decoration: BoxDecoration(
                color: t.primary,
                shape: BoxShape.circle,
                border: Border.all(color: t.surface, width: 2),
              ),
              child: Icon(LucideIcons.warehouse, size: 14, color: t.surface),
            ),
          ),
        ),
      );
    }

    if (_userLocation != null) {
      markers.add(
        Marker(
          point: _userLocation!,
          width: 28,
          height: 28,
          child: Container(
            decoration: BoxDecoration(
              color: t.accent,
              shape: BoxShape.circle,
              border: Border.all(color: t.surface, width: 2),
            ),
            child: Icon(LucideIcons.locateFixed, size: 14, color: t.surface),
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: Text(i18n.tx('DPC Map')),
        actions: [
          IconButton(
            onPressed: () => context.push('/centres/schedules'),
            tooltip: i18n.tx('Centre schedules'),
            icon: Icon(LucideIcons.list, size: 19, color: t.ink),
          ),
          IconButton(
            onPressed: _pickDistrictSheet,
            tooltip: i18n.tx('Filter by district'),
            icon: Icon(LucideIcons.filter, size: 19, color: t.ink),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  Expanded(
                    child: HarvqButton(
                      label: _selectedDistrict ?? i18n.tx('All districts'),
                      icon: LucideIcons.mapPin,
                      variant: HarvqButtonVariant.outline,
                      onPressed: _pickDistrictSheet,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: HarvqButton(
                      label: i18n.tx('Nearest (GPS)'),
                      icon: LucideIcons.locateFixed,
                      loading: _locating,
                      onPressed: _findNearestByGps,
                    ),
                  ),
                ],
              ),
            ),
            if (_gpsNotice != null)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: HarvqBanner(message: _gpsNotice!, icon: LucideIcons.info),
              ),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
              ),
            const SizedBox(height: 8),
            Expanded(
              child: _loading
                  ? const Padding(
                      padding: EdgeInsets.all(16),
                      child: HarvqShimmerBox(height: 300, radius: 12),
                    )
                  : FlutterMap(
                      mapController: _mapCtrl,
                      options: const MapOptions(
                        initialCenter: _tnCenter,
                        initialZoom: 7.0,
                      ),
                      children: [
                        TileLayer(
                          urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                          userAgentPackageName: 'com.harvq.tndpc',
                        ),
                        MarkerLayer(markers: markers),
                      ],
                    ),
            ),
            if (_nearest.isNotEmpty)
              Container(
                height: 112,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: t.surface,
                  border: Border(top: BorderSide(color: t.border, width: 1)),
                ),
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: _nearest.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 8),
                  itemBuilder: (_, idx) {
                    final n = _nearest[idx];
                    return SizedBox(
                      width: 210,
                      child: HarvqCard(
                        padding: const EdgeInsets.all(10),
                        onTap: () => _showCentreDetails(n),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              (n['name'] ?? 'DPC').toString(),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                            ),
                            Text(
                              '${n['district'] ?? ''}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                            if (n['distanceKm'] != null)
                              Text(
                                '${n['distanceKm']} km',
                                style: context.monoStyle(fontSize: 11, color: t.primary),
                              ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }
}
