import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'app.dart';
import 'core/app_controller.dart';
import 'core/storage.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final store = await LocalStore.open();
  final container = ProviderContainer(overrides: [localStoreProvider.overrideWithValue(store)]);
  await container.read(appControllerProvider.notifier).initialize();
  runApp(UncontrolledProviderScope(container: container, child: const NavPodApp()));
}
