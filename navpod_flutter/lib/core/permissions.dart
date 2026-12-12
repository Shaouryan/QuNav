import 'dart:io';

import 'package:permission_handler/permission_handler.dart';
import 'package:url_launcher/url_launcher.dart';

class AppPermissions {
  Future<void> ensureBle() async {
    if (Platform.isAndroid) {
      final statuses = await [Permission.bluetoothScan, Permission.bluetoothConnect].request();
      if (statuses.values.any((s) => s.isPermanentlyDenied)) {
        throw StateError('Bluetooth permission is blocked. Enable Nearby devices in system settings.');
      }
      if (statuses.values.any((s) => !s.isGranted)) {
        throw StateError('Nearby devices permission is required to find NavPod.');
      }
    }
  }

  Future<void> ensureNavigation() async {
    if (!await Permission.locationWhenInUse.request().isGranted) {
      throw StateError('Location permission is required for GPS navigation.');
    }
    if (Platform.isAndroid) await Permission.notification.request();
    var background = await Permission.locationAlways.status;
    if (!background.isGranted) background = await Permission.locationAlways.request();
    if (!background.isGranted) {
      throw StateError('Allow location “All the time” so navigation can continue while the phone is locked.');
    }
  }

  Future<Map<String, bool>> snapshot() async {
    return {
      'locationWhenInUse': await Permission.locationWhenInUse.isGranted,
      'locationAlways': await Permission.locationAlways.isGranted,
      'notification': await Permission.notification.isGranted,
      'bluetooth': Platform.isIOS || await Permission.bluetoothConnect.isGranted,
      'ignoreBatteryOptimizations': !Platform.isAndroid || await Permission.ignoreBatteryOptimizations.isGranted,
    };
  }

  Future<void> requestBatteryExemption() async {
    if (Platform.isAndroid) {
      await Permission.ignoreBatteryOptimizations.request();
    }
  }

  Future<void> openSystemSettings() => openAppSettings();

  Future<void> openLocationSettings() async {
    if (Platform.isAndroid) {
      await launchUrl(Uri.parse('package:com.navpod.app'), mode: LaunchMode.externalApplication);
    }
    await openAppSettings();
  }
}
