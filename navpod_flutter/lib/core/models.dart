import 'dart:math' as math;

import 'package:flutter/foundation.dart';

@immutable
class GeoPoint {
  const GeoPoint(this.latitude, this.longitude);
  final double latitude;
  final double longitude;
  bool get isInIndia => latitude >= 6 && latitude <= 37.5 && longitude >= 68 && longitude <= 97.6;
  Map<String, dynamic> toJson() => {'lat': latitude, 'lng': longitude};
  factory GeoPoint.fromJson(Map<String, dynamic> json) => GeoPoint((json['lat'] as num).toDouble(), (json['lng'] as num).toDouble());
}

@immutable
class Place {
  const Place({required this.id, required this.name, required this.address, required this.point, this.kind = PlaceKind.search});
  final String id;
  final String name;
  final String address;
  final GeoPoint point;
  final PlaceKind kind;
  Place copyWith({PlaceKind? kind, String? name, String? address}) =>
      Place(id: id, name: name ?? this.name, address: address ?? this.address, point: point, kind: kind ?? this.kind);
  Map<String, dynamic> toJson() => {'id': id, 'name': name, 'address': address, 'point': point.toJson(), 'kind': kind.name};
  factory Place.fromJson(Map<String, dynamic> json) => Place(
        id: json['id'] as String,
        name: json['name'] as String,
        address: json['address'] as String,
        point: GeoPoint.fromJson(json['point'] as Map<String, dynamic>),
        kind: PlaceKind.values.asNameMap()[json['kind']] ?? PlaceKind.search,
      );
}

enum PlaceKind { home, work, favorite, recent, search }

enum ManeuverType { straight, left, right, slightLeft, slightRight, sharpLeft, sharpRight, uturn, merge, fork, roundabout, arrive, depart }

enum NavigationState { idle, navigating, paused, rerouting, arrived }

enum AlertFlag {
  offRoute,
  gpsWeak,
  bleWeak,
  lowDeviceBattery,
  lowPhoneBattery,
  arriving,
}

@immutable
class Lane {
  const Lane(this.indications, this.active);
  final List<String> indications;
  final bool active;
}

@immutable
class Maneuver {
  const Maneuver({
    required this.id,
    required this.type,
    required this.instruction,
    required this.point,
    required this.atDistance,
    this.street = '',
    this.lanes = const [],
  });
  final String id;
  final ManeuverType type;
  final String instruction;
  final GeoPoint point;
  final double atDistance;
  final String street;
  final List<Lane> lanes;
  Map<String, dynamic> toJson() => {
        'id': id,
        'type': type.index,
        'instruction': instruction,
        'point': point.toJson(),
        'atDistance': atDistance,
        'street': street,
      };
  factory Maneuver.fromJson(Map<String, dynamic> json) => Maneuver(
        id: json['id'] as String,
        type: ManeuverType.values[(json['type'] as num).toInt()],
        instruction: json['instruction'] as String,
        point: GeoPoint.fromJson(json['point'] as Map<String, dynamic>),
        atDistance: (json['atDistance'] as num).toDouble(),
        street: json['street'] as String? ?? '',
      );
}

@immutable
class NavRoute {
  const NavRoute({
    required this.id,
    required this.origin,
    required this.destination,
    required this.points,
    required this.maneuvers,
    required this.distanceMeters,
    required this.durationSeconds,
    this.cached = false,
    this.label = 'Recommended',
  });
  final String id;
  final Place origin;
  final Place destination;
  final List<GeoPoint> points;
  final List<Maneuver> maneuvers;
  final double distanceMeters;
  final double durationSeconds;
  final bool cached;
  final String label;
  NavRoute copyWith({bool? cached, String? label, String? id}) => NavRoute(
        id: id ?? this.id,
        origin: origin,
        destination: destination,
        points: points,
        maneuvers: maneuvers,
        distanceMeters: distanceMeters,
        durationSeconds: durationSeconds,
        cached: cached ?? this.cached,
        label: label ?? this.label,
      );
  Map<String, dynamic> toJson() => {
        'id': id,
        'origin': origin.toJson(),
        'destination': destination.toJson(),
        'points': points.map((p) => p.toJson()).toList(),
        'maneuvers': maneuvers.map((m) => m.toJson()).toList(),
        'distance': distanceMeters,
        'duration': durationSeconds,
        'cached': cached,
        'label': label,
      };
  factory NavRoute.fromJson(Map<String, dynamic> json) => NavRoute(
        id: json['id'] as String,
        origin: Place.fromJson(json['origin'] as Map<String, dynamic>),
        destination: Place.fromJson(json['destination'] as Map<String, dynamic>),
        points: (json['points'] as List).map((p) => GeoPoint.fromJson((p as Map).cast<String, dynamic>())).toList(),
        maneuvers: (json['maneuvers'] as List).map((m) => Maneuver.fromJson((m as Map).cast<String, dynamic>())).toList(),
        distanceMeters: (json['distance'] as num).toDouble(),
        durationSeconds: (json['duration'] as num).toDouble(),
        cached: json['cached'] as bool? ?? false,
        label: json['label'] as String? ?? 'Recommended',
      );
}

@immutable
class NavSettings {
  const NavSettings({
    this.voiceEnabled = false,
    this.voiceMuted = false,
    this.voiceLanguage = 'en-IN',
    this.voiceVolume = .7,
    this.speechRate = .5,
    this.metric = true,
    this.simulation = false,
    this.developerMode = false,
    this.bleDebug = false,
    this.autoReconnect = true,
    this.avoidHighways = false,
    this.avoidTolls = true,
    this.shortestRoute = false,
    this.mapboxToken = '',
    this.theme = 'dark',
    this.autoBrightness = true,
    this.screenTimeoutSeconds = 0,
    this.podBrightness = 80,
    this.reduceGpsWhenStationary = true,
    this.firmwareManifestUrl = '',
  });
  final bool voiceEnabled;
  final bool voiceMuted;
  final String voiceLanguage;
  final double voiceVolume;
  final double speechRate;
  final bool metric;
  final bool simulation;
  final bool developerMode;
  final bool bleDebug;
  final bool autoReconnect;
  final bool avoidHighways;
  final bool avoidTolls;
  final bool shortestRoute;
  final String mapboxToken;
  final String theme;
  final bool autoBrightness;
  final int screenTimeoutSeconds;
  final int podBrightness;
  final bool reduceGpsWhenStationary;
  final String firmwareManifestUrl;

  NavSettings copyWith({
    bool? voiceEnabled,
    bool? voiceMuted,
    String? voiceLanguage,
    double? voiceVolume,
    double? speechRate,
    bool? metric,
    bool? simulation,
    bool? developerMode,
    bool? bleDebug,
    bool? autoReconnect,
    bool? avoidHighways,
    bool? avoidTolls,
    bool? shortestRoute,
    String? mapboxToken,
    String? theme,
    bool? autoBrightness,
    int? screenTimeoutSeconds,
    int? podBrightness,
    bool? reduceGpsWhenStationary,
    String? firmwareManifestUrl,
  }) =>
      NavSettings(
        voiceEnabled: voiceEnabled ?? this.voiceEnabled,
        voiceMuted: voiceMuted ?? this.voiceMuted,
        voiceLanguage: voiceLanguage ?? this.voiceLanguage,
        voiceVolume: voiceVolume ?? this.voiceVolume,
        speechRate: speechRate ?? this.speechRate,
        metric: metric ?? this.metric,
        simulation: simulation ?? this.simulation,
        developerMode: developerMode ?? this.developerMode,
        bleDebug: bleDebug ?? this.bleDebug,
        autoReconnect: autoReconnect ?? this.autoReconnect,
        avoidHighways: avoidHighways ?? this.avoidHighways,
        avoidTolls: avoidTolls ?? this.avoidTolls,
        shortestRoute: shortestRoute ?? this.shortestRoute,
        mapboxToken: mapboxToken ?? this.mapboxToken,
        theme: theme ?? this.theme,
        autoBrightness: autoBrightness ?? this.autoBrightness,
        screenTimeoutSeconds: screenTimeoutSeconds ?? this.screenTimeoutSeconds,
        podBrightness: podBrightness ?? this.podBrightness,
        reduceGpsWhenStationary: reduceGpsWhenStationary ?? this.reduceGpsWhenStationary,
        firmwareManifestUrl: firmwareManifestUrl ?? this.firmwareManifestUrl,
      );

  Map<String, dynamic> toJson() => {
        'voiceEnabled': voiceEnabled,
        'voiceMuted': voiceMuted,
        'voiceLanguage': voiceLanguage,
        'voiceVolume': voiceVolume,
        'speechRate': speechRate,
        'metric': metric,
        'simulation': simulation,
        'developerMode': developerMode,
        'bleDebug': bleDebug,
        'autoReconnect': autoReconnect,
        'avoidHighways': avoidHighways,
        'avoidTolls': avoidTolls,
        'shortestRoute': shortestRoute,
        'theme': theme,
        'autoBrightness': autoBrightness,
        'screenTimeoutSeconds': screenTimeoutSeconds,
        'podBrightness': podBrightness,
        'reduceGpsWhenStationary': reduceGpsWhenStationary,
        'firmwareManifestUrl': firmwareManifestUrl,
      };

  factory NavSettings.fromJson(Map<String, dynamic> json, {String token = ''}) => NavSettings(
        voiceEnabled: json['voiceEnabled'] as bool? ?? false,
        voiceMuted: json['voiceMuted'] as bool? ?? false,
        voiceLanguage: json['voiceLanguage'] as String? ?? 'en-IN',
        voiceVolume: (json['voiceVolume'] as num? ?? .7).toDouble(),
        speechRate: (json['speechRate'] as num? ?? .5).toDouble(),
        metric: json['metric'] as bool? ?? true,
        simulation: json['simulation'] as bool? ?? false,
        developerMode: json['developerMode'] as bool? ?? false,
        bleDebug: json['bleDebug'] as bool? ?? false,
        autoReconnect: json['autoReconnect'] as bool? ?? true,
        avoidHighways: json['avoidHighways'] as bool? ?? false,
        avoidTolls: json['avoidTolls'] as bool? ?? true,
        shortestRoute: json['shortestRoute'] as bool? ?? false,
        mapboxToken: token,
        theme: json['theme'] as String? ?? 'dark',
        autoBrightness: json['autoBrightness'] as bool? ?? true,
        screenTimeoutSeconds: (json['screenTimeoutSeconds'] as num?)?.toInt() ?? 0,
        podBrightness: (json['podBrightness'] as num?)?.toInt() ?? 80,
        reduceGpsWhenStationary: json['reduceGpsWhenStationary'] as bool? ?? true,
        firmwareManifestUrl: json['firmwareManifestUrl'] as String? ?? '',
      );
}

enum DeviceConnection { disconnected, scanning, connecting, connected, reconnecting }

@immutable
class DeviceSnapshot {
  const DeviceSnapshot({
    this.connection = DeviceConnection.disconnected,
    this.name = 'NavPod',
    this.id,
    this.rssi,
    this.battery,
    this.firmware = '—',
    this.serial = '—',
    this.mtu = 23,
    this.simulated = false,
    this.storageUsedBytes,
    this.storageTotalBytes,
    this.error,
  });
  final DeviceConnection connection;
  final String name;
  final String? id;
  final int? rssi;
  final int? battery;
  final String firmware;
  final String serial;
  final int mtu;
  final bool simulated;
  final int? storageUsedBytes;
  final int? storageTotalBytes;
  final String? error;

  int get signalQuality {
    final value = rssi;
    if (value == null) return 0;
    if (value >= -50) return 4;
    if (value >= -60) return 3;
    if (value >= -70) return 2;
    if (value >= -80) return 1;
    return 0;
  }

  DeviceSnapshot copyWith({
    DeviceConnection? connection,
    String? name,
    String? id,
    int? rssi,
    int? battery,
    String? firmware,
    String? serial,
    int? mtu,
    bool? simulated,
    int? storageUsedBytes,
    int? storageTotalBytes,
    String? error,
    bool clearError = false,
  }) =>
      DeviceSnapshot(
        connection: connection ?? this.connection,
        name: name ?? this.name,
        id: id ?? this.id,
        rssi: rssi ?? this.rssi,
        battery: battery ?? this.battery,
        firmware: firmware ?? this.firmware,
        serial: serial ?? this.serial,
        mtu: mtu ?? this.mtu,
        simulated: simulated ?? this.simulated,
        storageUsedBytes: storageUsedBytes ?? this.storageUsedBytes,
        storageTotalBytes: storageTotalBytes ?? this.storageTotalBytes,
        error: clearError ? null : error ?? this.error,
      );
}

@immutable
class NavigationSnapshot {
  const NavigationSnapshot({
    this.route,
    this.position = const GeoPoint(12.9719, 77.6412),
    this.heading = 0,
    this.speedKph = 0,
    this.progressMeters = 0,
    this.distanceToTurn = 0,
    this.remainingMeters = 0,
    this.maneuverIndex = 0,
    this.offRoute = false,
    this.recalculating = false,
    this.arrived = false,
    this.paused = false,
    this.simulating = false,
    this.accuracy,
    this.elapsedSeconds = 0,
    this.phoneBattery,
    this.etaSeconds = 0,
    this.rideDistanceMeters = 0,
    this.voiceMuted = false,
  });
  final NavRoute? route;
  final GeoPoint position;
  final double heading;
  final double speedKph;
  final double progressMeters;
  final double distanceToTurn;
  final double remainingMeters;
  final int maneuverIndex;
  final bool offRoute;
  final bool recalculating;
  final bool arrived;
  final bool paused;
  final bool simulating;
  final double? accuracy;
  final int elapsedSeconds;
  final int? phoneBattery;
  final int etaSeconds;
  final double rideDistanceMeters;
  final bool voiceMuted;

  ManeuverType get direction =>
      route == null || route!.maneuvers.isEmpty ? ManeuverType.straight : route!.maneuvers[math.min(maneuverIndex, route!.maneuvers.length - 1)].type;

  String get currentStreet {
    if (route == null || route!.maneuvers.isEmpty) return '';
    final index = math.max(0, maneuverIndex - 1).clamp(0, route!.maneuvers.length - 1);
    return route!.maneuvers[index].street;
  }

  String get nextStreet {
    if (route == null || route!.maneuvers.isEmpty) return '';
    return route!.maneuvers[math.min(maneuverIndex, route!.maneuvers.length - 1)].street;
  }

  double get averageSpeedKph {
    if (elapsedSeconds <= 0) return 0;
    return (rideDistanceMeters / elapsedSeconds) * 3.6;
  }

  NavigationState get navigationState {
    if (route == null) return NavigationState.idle;
    if (arrived) return NavigationState.arrived;
    if (recalculating) return NavigationState.rerouting;
    if (paused) return NavigationState.paused;
    return NavigationState.navigating;
  }

  NavigationSnapshot copyWith({
    NavRoute? route,
    GeoPoint? position,
    double? heading,
    double? speedKph,
    double? progressMeters,
    double? distanceToTurn,
    double? remainingMeters,
    int? maneuverIndex,
    bool? offRoute,
    bool? recalculating,
    bool? arrived,
    bool? paused,
    bool? simulating,
    double? accuracy,
    int? elapsedSeconds,
    int? phoneBattery,
    int? etaSeconds,
    double? rideDistanceMeters,
    bool? voiceMuted,
  }) =>
      NavigationSnapshot(
        route: route ?? this.route,
        position: position ?? this.position,
        heading: heading ?? this.heading,
        speedKph: speedKph ?? this.speedKph,
        progressMeters: progressMeters ?? this.progressMeters,
        distanceToTurn: distanceToTurn ?? this.distanceToTurn,
        remainingMeters: remainingMeters ?? this.remainingMeters,
        maneuverIndex: maneuverIndex ?? this.maneuverIndex,
        offRoute: offRoute ?? this.offRoute,
        recalculating: recalculating ?? this.recalculating,
        arrived: arrived ?? this.arrived,
        paused: paused ?? this.paused,
        simulating: simulating ?? this.simulating,
        accuracy: accuracy ?? this.accuracy,
        elapsedSeconds: elapsedSeconds ?? this.elapsedSeconds,
        phoneBattery: phoneBattery ?? this.phoneBattery,
        etaSeconds: etaSeconds ?? this.etaSeconds,
        rideDistanceMeters: rideDistanceMeters ?? this.rideDistanceMeters,
        voiceMuted: voiceMuted ?? this.voiceMuted,
      );
}

@immutable
class RoutePreview {
  const RoutePreview({required this.destination, required this.options});
  final Place destination;
  final List<NavRoute> options;
}

@immutable
class OtaProgress {
  const OtaProgress({
    this.phase = OtaPhase.idle,
    this.progress = 0,
    this.currentVersion = '',
    this.latestVersion = '',
    this.message = '',
    this.error,
  });
  final OtaPhase phase;
  final double progress;
  final String currentVersion;
  final String latestVersion;
  final String message;
  final String? error;
  OtaProgress copyWith({OtaPhase? phase, double? progress, String? currentVersion, String? latestVersion, String? message, String? error, bool clearError = false}) =>
      OtaProgress(
        phase: phase ?? this.phase,
        progress: progress ?? this.progress,
        currentVersion: currentVersion ?? this.currentVersion,
        latestVersion: latestVersion ?? this.latestVersion,
        message: message ?? this.message,
        error: clearError ? null : error ?? this.error,
      );
}

enum OtaPhase { idle, checking, downloading, verifying, transferring, finishing, complete, failed }

@immutable
class MapRegion {
  const MapRegion({
    required this.id,
    required this.name,
    required this.west,
    required this.south,
    required this.east,
    required this.north,
    this.minZoom = 6,
    this.maxZoom = 12,
  });
  final String id;
  final String name;
  final double west, south, east, north;
  final int minZoom, maxZoom;
}

@immutable
class OfflinePackStatus {
  const OfflinePackStatus({required this.region, this.downloadedTiles = 0, this.totalTiles = 0, this.bytes = 0, this.ready = false, this.error});
  final MapRegion region;
  final int downloadedTiles;
  final int totalTiles;
  final int bytes;
  final bool ready;
  final String? error;
  double get progress => totalTiles == 0 ? 0 : downloadedTiles / totalTiles;
}
