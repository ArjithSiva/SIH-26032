import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:harvq_mobile/app.dart';

void main() {
  testWidgets('HarvqApp boots to Farmer Sign In screen', (tester) async {
    await tester.pumpWidget(const ProviderScope(child: HarvqApp()));
    await tester.pumpAndSettle();

    expect(find.text('HarvQ'), findsWidgets);
    expect(find.text('Farmer Sign In'), findsOneWidget);
    expect(find.text('Send OTP'), findsOneWidget);
  });
}
