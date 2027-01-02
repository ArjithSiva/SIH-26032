enum UserRole { farmer, officer, admin }

extension UserRoleX on UserRole {
  String get nameKey => switch (this) {
        UserRole.farmer => 'farmer',
        UserRole.officer => 'officer',
        UserRole.admin => 'admin',
      };

  static UserRole? fromString(String? value) {
    return switch (value) {
      'farmer' => UserRole.farmer,
      'officer' => UserRole.officer,
      'admin' => UserRole.admin,
      _ => null,
    };
  }
}

class AuthSession {
  final String token;
  final UserRole role;
  final Map<String, dynamic> profile;

  const AuthSession({
    required this.token,
    required this.role,
    required this.profile,
  });

  String? get userId {
    final id = profile['_id'] ?? profile['id'];
    return id?.toString();
  }

  String get displayName {
    final name = profile['name'] ?? profile['centreName'] ?? profile['username'];
    if (name is String && name.trim().isNotEmpty) return name.trim();
    return switch (role) {
      UserRole.farmer => 'Farmer',
      UserRole.officer => 'Procurement Officer',
      UserRole.admin => 'State Admin',
    };
  }

  bool get mustChangePassword => profile['mustChangePassword'] == true;

  AuthSession copyWith({
    String? token,
    UserRole? role,
    Map<String, dynamic>? profile,
  }) {
    return AuthSession(
      token: token ?? this.token,
      role: role ?? this.role,
      profile: profile ?? this.profile,
    );
  }

  Map<String, dynamic> toJson() => {
        'token': token,
        'role': role.nameKey,
        'profile': profile,
      };

  static AuthSession? fromJson(Map<String, dynamic>? json) {
    if (json == null) return null;
    final token = json['token']?.toString();
    final role = UserRoleX.fromString(json['role']?.toString());
    final profile = json['profile'];
    if (token == null || token.isEmpty || role == null || profile is! Map) {
      return null;
    }
    return AuthSession(
      token: token,
      role: role,
      profile: Map<String, dynamic>.from(profile),
    );
  }
}
