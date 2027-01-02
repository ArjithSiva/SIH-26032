class LocaleOption {
  final String code;
  final String nativeName;
  final String englishName;

  const LocaleOption(this.code, this.nativeName, this.englishName);
}

/// Same 23 locales shipped in `frontend/src/locales/*.json`.
const List<LocaleOption> kSupportedLocales = [
  LocaleOption('en', 'English', 'English'),
  LocaleOption('ta', 'தமிழ்', 'Tamil'),
  LocaleOption('hi', 'हिन्दी', 'Hindi'),
  LocaleOption('te', 'తెలుగు', 'Telugu'),
  LocaleOption('kn', 'ಕನ್ನಡ', 'Kannada'),
  LocaleOption('ml', 'മലയാളം', 'Malayalam'),
  LocaleOption('bn', 'বাংলা', 'Bengali'),
  LocaleOption('mr', 'मराठी', 'Marathi'),
  LocaleOption('gu', 'ગુજરાતી', 'Gujarati'),
  LocaleOption('pa', 'ਪੰਜਾਬੀ', 'Punjabi'),
  LocaleOption('or', 'ଓଡ଼ିଆ', 'Odia'),
  LocaleOption('as', 'অসমীয়া', 'Assamese'),
  LocaleOption('ur', 'اردو', 'Urdu'),
  LocaleOption('ne', 'नेपाली', 'Nepali'),
  LocaleOption('sa', 'संस्कृतम्', 'Sanskrit'),
  LocaleOption('kok', 'कोंकणी', 'Konkani'),
  LocaleOption('mai', 'मैथिली', 'Maithili'),
  LocaleOption('brx', 'बड़ो', 'Bodo'),
  LocaleOption('doi', 'डोगरी', 'Dogri'),
  LocaleOption('ks', 'कॉशुर', 'Kashmiri'),
  LocaleOption('mni', 'মৈতৈলোন্', 'Manipuri'),
  LocaleOption('sat', 'ᱥᱟᱱᱛᱟᱲᱤ', 'Santali'),
  LocaleOption('sd', 'سنڌي', 'Sindhi'),
];
