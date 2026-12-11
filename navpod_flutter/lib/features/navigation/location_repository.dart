import 'dart:io';
import 'package:geolocator/geolocator.dart';
import 'package:geolocator_android/geolocator_android.dart';
import 'package:geolocator_apple/geolocator_apple.dart';

class LocationRepository {
  Stream<Position> positions() => Geolocator.getPositionStream(locationSettings: _settings());
  Future<Position> current() => Geolocator.getCurrentPosition(locationSettings: _settings(), timeLimit: const Duration(seconds: 15));
  LocationSettings _settings() {
    if (Platform.isAndroid) return AndroidSettings(accuracy: LocationAccuracy.best, distanceFilter: 0, intervalDuration: const Duration(milliseconds: 100), foregroundNotificationConfig: const ForegroundNotificationConfig(notificationTitle: 'NavPod navigation active', notificationText: 'Turn guidance continues while your phone is locked.', notificationChannelName: 'Navigation', enableWakeLock: true, setOngoing: true));
    return AppleSettings(accuracy: LocationAccuracy.best, activityType: ActivityType.fitness, distanceFilter: 0, pauseLocationUpdatesAutomatically: false, showBackgroundLocationIndicator: true);
  }
}
