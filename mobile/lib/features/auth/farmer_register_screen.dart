import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/auth/auth_models.dart';
import '../../core/theme/harvq_theme.dart';
import '../../core/theme/harvq_widgets.dart';

/// 6-step Farmer Registration wizard matching `frontend/src/pages/farmer/Register.jsx`.
/// File picker permission for lease PDF upload is requested ONLY when tapped.
class FarmerRegisterScreen extends ConsumerStatefulWidget {
  const FarmerRegisterScreen({super.key});

  @override
  ConsumerState<FarmerRegisterScreen> createState() => _FarmerRegisterScreenState();
}

class _FarmerRegisterScreenState extends ConsumerState<FarmerRegisterScreen> {
  int _step = 0;
  bool _loading = false;
  String? _error;
  String? _devOtp;

  String? _farmerId;

  // Step 1: Basic + OTP
  final _nameCtrl = TextEditingController();
  final _mobileCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();
  bool _otpSent = false;

  // Step 2: Location (Tamil Nadu only)
  List<String> _districts = [];
  List<String> _taluks = [];
  List<String> _villages = [];
  String? _district;
  String? _taluk;
  String? _village;
  final _pincodeCtrl = TextEditingController();

  // Step 3: Aadhaar KYC
  final _aadhaarCtrl = TextEditingController();
  final _aadhaarOtpCtrl = TextEditingController();
  bool _aadhaarOtpSent = false;

  // Step 4: Land records & Lease PDF
  final _pattaCtrl = TextEditingController();
  final _chittaCtrl = TextEditingController();
  String _tenure = 'owned';
  PlatformFile? _leaseFile;

  // Step 5: Policy
  bool _policyAccepted = false;

  // Step 6: Preferred centres
  List<Map<String, dynamic>> _centres = [];
  final Set<String> _selectedCentreIds = {};

  @override
  void initState() {
    super.initState();
    _loadDistricts();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _mobileCtrl.dispose();
    _otpCtrl.dispose();
    _pincodeCtrl.dispose();
    _aadhaarCtrl.dispose();
    _aadhaarOtpCtrl.dispose();
    _pattaCtrl.dispose();
    _chittaCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadDistricts() async {
    try {
      final res = await ref.read(apiClientProvider).dio.get<dynamic>('/geo/districts');
      if (res.data is List && mounted) {
        setState(() {
          _districts = (res.data as List).map((e) => e.toString()).toList()..sort();
        });
      }
    } catch (_) {}
  }

  Future<void> _loadTaluks(String district) async {
    try {
      final res = await ref.read(apiClientProvider).dio.get<dynamic>(
        '/geo/taluks',
        queryParameters: {'district': district},
      );
      if (res.data is List && mounted) {
        setState(() {
          _taluks = (res.data as List).map((e) => e.toString()).toList()..sort();
          _taluk = null;
          _village = null;
          _villages = [];
        });
      }
    } catch (_) {}
  }

  Future<void> _loadVillages(String district, String taluk) async {
    try {
      final res = await ref.read(apiClientProvider).dio.get<dynamic>(
        '/geo/villages',
        queryParameters: {'district': district, 'taluk': taluk},
      );
      if (res.data is List && mounted) {
        setState(() {
          _villages = (res.data as List).map((e) => e.toString()).toList()..sort();
          _village = null;
        });
      }
    } catch (_) {}
  }

  Future<String?> _pickOption(String title, List<String> options) {
    final t = context.tokens;
    return showModalBottomSheet<String>(
      context: context,
      backgroundColor: t.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(t.radiusLg)),
        side: BorderSide(color: t.borderStrong, width: 1),
      ),
      builder: (ctx) => SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(ctx).height * 0.6,
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.all(14),
                child: Text(title, style: Theme.of(ctx).textTheme.titleLarge),
              ),
              Expanded(
                child: ListView.separated(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
                  itemCount: options.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 6),
                  itemBuilder: (_, idx) => HarvqCard(
                    padding: const EdgeInsets.all(12),
                    onTap: () => Navigator.of(ctx).pop(options[idx]),
                    child: Text(options[idx]),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _registerAndSendOtp() async {
    if (_nameCtrl.text.trim().length < 2) {
      setState(() => _error = 'Enter your full name.');
      return;
    }
    if (!RegExp(r'^[6-9]\d{9}$').hasMatch(_mobileCtrl.text.trim())) {
      setState(() => _error = 'Enter a valid 10-digit mobile number.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<dynamic>(
        '/auth/farmer/register',
        data: {
          'name': _nameCtrl.text.trim(),
          'mobileNumber': _mobileCtrl.text.trim(),
        },
      );
      final data = res.data;
      setState(() {
        _otpSent = true;
        if (data is Map && data['devCode'] != null) {
          _devOtp = data['devCode'].toString();
        }
      });
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _verifyRegistrationOtp() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<dynamic>(
        '/auth/farmer/verify-otp',
        data: {
          'mobileNumber': _mobileCtrl.text.trim(),
          'code': _otpCtrl.text.trim(),
        },
      );
      final data = res.data;
      if (data is Map && data['token'] != null && data['farmer'] is Map) {
        final farmer = Map<String, dynamic>.from(data['farmer'] as Map);
        await ref.read(authControllerProvider.notifier).login(
              data['token'].toString(),
              farmer,
              UserRole.farmer,
            );
        setState(() {
          _farmerId = (farmer['_id'] ?? farmer['id']).toString();
          _devOtp = null;
          _step = 1;
        });
      }
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _saveLocation() async {
    if (_district == null || _taluk == null || _village == null) {
      setState(() => _error = 'Select district, taluk, and village.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref.read(apiClientProvider).dio.put<dynamic>(
        '/farmers/$_farmerId/location',
        data: {
          'state': 'Tamil Nadu',
          'district': _district,
          'taluk': _taluk,
          'village': _village,
          'pincode': _pincodeCtrl.text.trim(),
        },
      );
      setState(() => _step = 2);
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _requestAadhaarOtp() async {
    if (_aadhaarCtrl.text.trim().length != 12) {
      setState(() => _error = 'Enter a 12-digit Aadhaar number.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final dio = ref.read(apiClientProvider).dio;
      await dio.put<dynamic>(
        '/farmers/$_farmerId/aadhar',
        data: {'aadharNumber': _aadhaarCtrl.text.trim()},
      );
      final res = await dio.post<dynamic>('/farmers/$_farmerId/kyc/request-otp');
      setState(() {
        _aadhaarOtpSent = true;
        if (res.data is Map && res.data['devCode'] != null) {
          _devOtp = res.data['devCode'].toString();
        }
      });
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _verifyAadhaarOtp() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref.read(apiClientProvider).dio.post<dynamic>(
        '/farmers/$_farmerId/kyc/verify-otp',
        data: {'code': _aadhaarOtpCtrl.text.trim()},
      );
      setState(() {
        _devOtp = null;
        _step = 3;
      });
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _pickLeaseFile() async {
    setState(() => _error = null);
    try {
      final result = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['pdf', 'jpg', 'jpeg', 'png'],
      );
      if (result != null && result.files.isNotEmpty) {
        setState(() => _leaseFile = result.files.first);
      }
    } catch (_) {
      setState(() => _error = 'Could not open file picker. Please allow file access.');
    }
  }

  Future<void> _saveLandRecords() async {
    if (_tenure != 'owned' && _leaseFile == null) {
      setState(() => _error = 'Please upload your lease PDF or image.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final map = <String, dynamic>{
        'landDistrict': _district ?? '',
        'landTaluk': _taluk ?? '',
        'landVillage': _village ?? '',
        'pattaNumber': _pattaCtrl.text.trim(),
        'chittaNumber': _chittaCtrl.text.trim(),
        'landTenure': _tenure,
      };
      if (_leaseFile != null && _leaseFile!.path != null) {
        map['leaseDocument'] = await MultipartFile.fromFile(
          _leaseFile!.path!,
          filename: _leaseFile!.name,
        );
      }
      await ref.read(apiClientProvider).dio.put<dynamic>(
        '/farmers/$_farmerId/land-records',
        data: FormData.fromMap(map),
      );
      setState(() => _step = 4);
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _acceptPolicy() async {
    if (!_policyAccepted) {
      setState(() => _error = 'Please accept the procurement policy to continue.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final dio = ref.read(apiClientProvider).dio;
      await dio.put<dynamic>('/farmers/$_farmerId/policy', data: {'accepted': true});
      final res = await dio.get<dynamic>(
        '/centres',
        queryParameters: {
          if (_pincodeCtrl.text.trim().isNotEmpty) 'pincode': _pincodeCtrl.text.trim(),
        },
      );
      final raw = res.data is List ? res.data as List : const [];
      setState(() {
        _centres = raw
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .take(15)
            .toList();
        _step = 5;
      });
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _finishRegistration() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref.read(apiClientProvider).dio.put<dynamic>(
        '/farmers/$_farmerId/preferred-centres',
        data: {'centreIds': _selectedCentreIds.toList()},
      );
      await ref.read(authControllerProvider.notifier).refreshFarmerProfile();
      if (mounted) context.go('/farmer/home');
    } catch (e) {
      setState(() => _error = ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    const titles = [
      '1. Account & OTP',
      '2. Location (TN)',
      '3. Aadhaar KYC',
      '4. Land & Lease PDF',
      '5. Policy',
      '6. Preferred Centres',
    ];

    return Scaffold(
      appBar: AppBar(title: const Text('Farmer Registration')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Row(
              children: [
                HarvqBadge(label: 'Step ${_step + 1} of 6'),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(titles[_step], style: Theme.of(context).textTheme.titleMedium),
                ),
              ],
            ),
            const SizedBox(height: 12),
            if (_error != null) ...[
              HarvqBanner(message: _error!, icon: LucideIcons.circleAlert, isError: true),
              const SizedBox(height: 12),
            ],
            if (_devOtp != null) ...[
              HarvqBanner(message: 'Demo OTP code: $_devOtp', icon: LucideIcons.keyRound, isInfo: true),
              const SizedBox(height: 12),
            ],
            HarvqCard(
              padding: const EdgeInsets.all(18),
              strongBorder: true,
              child: switch (_step) {
                0 => Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      HarvqTextField(label: 'Full name', controller: _nameCtrl, enabled: !_otpSent),
                      const SizedBox(height: 12),
                      HarvqTextField(
                        label: 'Mobile number',
                        controller: _mobileCtrl,
                        enabled: !_otpSent,
                        keyboardType: TextInputType.phone,
                        maxLength: 10,
                        useMono: true,
                        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      ),
                      if (_otpSent) ...[
                        const SizedBox(height: 12),
                        HarvqTextField(
                          label: 'OTP code',
                          controller: _otpCtrl,
                          keyboardType: TextInputType.number,
                          maxLength: 6,
                          useMono: true,
                          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                        ),
                      ],
                      const SizedBox(height: 16),
                      HarvqButton(
                        label: _otpSent ? 'Verify & Continue' : 'Register & Send OTP',
                        loading: _loading,
                        onPressed: _otpSent ? _verifyRegistrationOtp : _registerAndSendOtp,
                      ),
                    ],
                  ),
                1 => Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const HarvqBanner(
                        message: 'State: Tamil Nadu (only Tamil Nadu DPCs supported).',
                        icon: LucideIcons.mapPin,
                        isInfo: true,
                      ),
                      const SizedBox(height: 12),
                      HarvqButton(
                        label: _district ?? 'Select District',
                        variant: HarvqButtonVariant.outline,
                        onPressed: _districts.isEmpty
                            ? null
                            : () async {
                                final d = await _pickOption('District', _districts);
                                if (d != null) {
                                  setState(() => _district = d);
                                  await _loadTaluks(d);
                                }
                              },
                      ),
                      const SizedBox(height: 10),
                      HarvqButton(
                        label: _taluk ?? 'Select Taluk',
                        variant: HarvqButtonVariant.outline,
                        onPressed: _taluks.isEmpty
                            ? null
                            : () async {
                                final v = await _pickOption('Taluk', _taluks);
                                if (v != null && _district != null) {
                                  setState(() => _taluk = v);
                                  await _loadVillages(_district!, v);
                                }
                              },
                      ),
                      const SizedBox(height: 10),
                      HarvqButton(
                        label: _village ?? 'Select Village',
                        variant: HarvqButtonVariant.outline,
                        onPressed: _villages.isEmpty
                            ? null
                            : () async {
                                final v = await _pickOption('Village', _villages);
                                if (v != null) setState(() => _village = v);
                              },
                      ),
                      const SizedBox(height: 12),
                      HarvqTextField(
                        label: 'Pincode',
                        controller: _pincodeCtrl,
                        keyboardType: TextInputType.number,
                        maxLength: 6,
                        useMono: true,
                      ),
                      const SizedBox(height: 16),
                      HarvqButton(label: 'Save & Continue', loading: _loading, onPressed: _saveLocation),
                    ],
                  ),
                2 => Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      HarvqTextField(
                        label: 'Aadhaar number (12 digits)',
                        controller: _aadhaarCtrl,
                        enabled: !_aadhaarOtpSent,
                        keyboardType: TextInputType.number,
                        maxLength: 12,
                        useMono: true,
                        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      ),
                      if (_aadhaarOtpSent) ...[
                        const SizedBox(height: 12),
                        HarvqTextField(
                          label: 'KYC OTP code',
                          controller: _aadhaarOtpCtrl,
                          keyboardType: TextInputType.number,
                          maxLength: 6,
                          useMono: true,
                        ),
                      ],
                      const SizedBox(height: 16),
                      HarvqButton(
                        label: _aadhaarOtpSent ? 'Verify KYC OTP' : 'Send KYC OTP',
                        loading: _loading,
                        onPressed: _aadhaarOtpSent ? _verifyAadhaarOtp : _requestAadhaarOtp,
                      ),
                    ],
                  ),
                3 => Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      HarvqTextField(label: 'Patta number', controller: _pattaCtrl),
                      const SizedBox(height: 12),
                      HarvqTextField(label: 'Chitta number', controller: _chittaCtrl),
                      const SizedBox(height: 12),
                      Row(
                        children: ['owned', 'leased'].map((val) {
                          final active = _tenure == val;
                          return Expanded(
                            child: Padding(
                              padding: const EdgeInsets.only(right: 6),
                              child: HarvqCard(
                                padding: const EdgeInsets.all(12),
                                color: active ? t.primary : t.surface,
                                strongBorder: active,
                                onTap: () => setState(() => _tenure = val),
                                child: Text(
                                  val == 'owned' ? 'Owned Land' : 'Leased Land',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    fontWeight: FontWeight.w600,
                                    color: active ? t.surface : t.ink,
                                  ),
                                ),
                              ),
                            ),
                          );
                        }).toList(),
                      ),
                      if (_tenure == 'leased') ...[
                        const SizedBox(height: 12),
                        HarvqButton(
                          label: _leaseFile == null
                              ? 'Upload Lease PDF / Image'
                              : _leaseFile!.name,
                          icon: LucideIcons.fileUp,
                          variant: HarvqButtonVariant.secondary,
                          onPressed: _pickLeaseFile,
                        ),
                      ],
                      const SizedBox(height: 16),
                      HarvqButton(label: 'Save Land Records', loading: _loading, onPressed: _saveLandRecords),
                    ],
                  ),
                4 => Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'By registering, you agree to bring harvested produce matching your booked crop, carry your QR Gate Pass, and arrive within your selected slot window.',
                        style: TextStyle(fontSize: 13, height: 1.45),
                      ),
                      const SizedBox(height: 14),
                      HarvqCard(
                        color: _policyAccepted ? t.primaryLight : t.surface,
                        strongBorder: _policyAccepted,
                        onTap: () => setState(() => _policyAccepted = !_policyAccepted),
                        child: Row(
                          children: [
                            Icon(
                              _policyAccepted ? LucideIcons.squareCheck : LucideIcons.square,
                              color: t.primary,
                            ),
                            const SizedBox(width: 10),
                            const Expanded(child: Text('I accept the TNCSC DPC procurement policy')),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                      HarvqButton(label: 'Accept & Continue', loading: _loading, onPressed: _acceptPolicy),
                    ],
                  ),
                _ => Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text('Select preferred centres (optional):', style: TextStyle(fontWeight: FontWeight.w600)),
                      const SizedBox(height: 10),
                      ..._centres.map((c) {
                        final id = c['_id'].toString();
                        final active = _selectedCentreIds.contains(id);
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: HarvqCard(
                            padding: const EdgeInsets.all(12),
                            color: active ? t.primaryLight : t.surface,
                            strongBorder: active,
                            onTap: () => setState(() {
                              if (active) {
                                _selectedCentreIds.remove(id);
                              } else {
                                _selectedCentreIds.add(id);
                              }
                            }),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    '${c['name']} (${c['district'] ?? ''})',
                                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                                  ),
                                ),
                                if (active) Icon(LucideIcons.check, size: 17, color: t.primary),
                              ],
                            ),
                          ),
                        );
                      }),
                      const SizedBox(height: 14),
                      HarvqButton(
                        label: 'Complete Registration',
                        icon: LucideIcons.check,
                        loading: _loading,
                        onPressed: _finishRegistration,
                      ),
                    ],
                  ),
              },
            ),
          ],
        ),
      ),
    );
  }
}
