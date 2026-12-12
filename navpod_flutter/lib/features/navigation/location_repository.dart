import 'dart:io';

import 'package:geolocator/geolocator.dart';
import 'package:geolocator_android/geolocator_android.dart';
import 'package:geolocator_apple/geolocator_apple.dart';

class LocationRepository {
  bool reduceWhenStationary = true;
  double lastSpeedMps = 0;

  Stream<Position> positions() => Geolocator.getPositionStream(locationSettings: settings());

  Future<Position> current() => Geolocator.getCurrentPosition(locationSettings: settings(), timeLimit: const Duration(seconds: 15));

  LocationSettings settings() {
    final stationary = reduceWhenStationary && lastSpeedMps < 1.2;
    final interval = stationary ? const Duration(seconds: 5) : const Duration(milliseconds: 400);
    if (Platform.isAndroid) {
      return AndroidSettings(
        accuracy: LocationAccuracy.best,
        distanceFilter: stationary ? 8 : 0,
        intervalDuration: interval,
        foregroundNotificationConfig: const ForegroundNotificationConfig(
          notificationTitle: 'NavPod navigation active',
          notificationText: 'Turn guidance continues while your phone is locked.',
          notificationChannelName: 'Navigation',
          enableWakeLock: true,
          setOngoing: true,
        ),
      );
    }
    return AppleSettings(
      accuracy: LocationAccuracy.best,
      activityType: ActivityType.automotiveNavigation,
      distanceFilter: stationary ? 8 : 0,
      pauseLocationUpdatesAutomatically: false,
      allowBackgroundLocationUpdates: true,
      showBackgroundLocationIndicator: true,
    );
  }
}
