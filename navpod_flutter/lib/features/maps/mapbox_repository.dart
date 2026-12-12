import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../../core/geo.dart';
import '../../core/models.dart';
import '../../core/storage.dart';

abstract interface class MapsRepository {
  Future<List<Place>> search(String query, GeoPoint proximity);
  Future<Place> reverse(GeoPoint point);
  Future<NavRoute> route(Place origin, Place destination, NavSettings settings);
  Future<List<NavRoute>> routes(Place origin, Place destination, NavSettings settings);
}

class MapboxRepository implements MapsRepository {
  MapboxRepository(this._client, this._token, [this._store]);
  final http.Client _client;
  final String _token;
  final LocalStore? _store;
  static const indiaBounds = '68.0,6.0,97.5,37.5';

  void _requireToken() {
    if (_token.trim().isEmpty) throw StateError('Add a Mapbox public token in Settings before searching or routing.');
  }

  @override
  Future<List<Place>> search(String query, GeoPoint proximity) async {
    final coordinate = RegExp(r'^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$').firstMatch(query);
    if (coordinate != null) {
      final point = GeoPoint(double.parse(coordinate.group(1)!), double.parse(coordinate.group(2)!));
      if (!point.isInIndia) return const [];
      return [Place(id: 'coordinate-${point.latitude}-${point.longitude}', name: 'Dropped point', address: '${point.latitude.toStringAsFixed(5)}, ${point.longitude.toStringAsFixed(5)}', point: point)];
    }
    if (query.trim().length < 2) return const [];
    try {
      _requireToken();
      final uri = Uri.https('api.mapbox.com', '/search/geocode/v6/forward', {
        'q': query.trim(),
        'country': 'in',
        'bbox': indiaBounds,
        'proximity': '${proximity.longitude},${proximity.latitude}',
        'autocomplete': 'true',
        'limit': '8',
        'access_token': _token,
      });
      final json = await _get(uri);
      final features = json['features'] as List? ?? const [];
      final places = features
          .where((f) {
            final properties = (f as Map)['properties'] as Map? ?? const {};
            final context = properties['context'] as Map? ?? const {};
            final country = context['country'] as Map? ?? const {};
            return (country['country_code'] as String? ?? 'IN').toUpperCase() == 'IN';
          })
          .map((f) {
            final map = (f as Map).cast<String, dynamic>();
            final properties = (map['properties'] as Map).cast<String, dynamic>();
            final coordinates = (map['geometry'] as Map)['coordinates'] as List;
            return Place(
              id: map['id'] as String? ?? properties['mapbox_id'] as String? ?? '${coordinates[0]}-${coordinates[1]}',
              name: properties['name'] as String? ?? 'Destination',
              address: properties['full_address'] as String? ?? properties['place_formatted'] as String? ?? 'India',
              point: GeoPoint((coordinates[1] as num).toDouble(), (coordinates[0] as num).toDouble()),
            );
          })
          .where((place) => place.point.isInIndia)
          .take(6)
          .toList();
      await _store?.saveJson('search_cache_${query.trim().toLowerCase()}', {'places': places.map((p) => p.toJson()).toList()});
      return places;
    } on SocketException {
      return _cachedSearch(query);
    } on TimeoutException {
      return _cachedSearch(query);
    } on http.ClientException {
      return _cachedSearch(query);
    }
  }

  List<Place> _cachedSearch(String query) {
    final raw = _store?.readJson('search_cache_${query.trim().toLowerCase()}') ?? const {};
    final places = raw['places'] as List? ?? const [];
    if (places.isEmpty) throw StateError('Search is offline and this query is not cached. Download maps or reconnect.');
    return places.map((p) => Place.fromJson((p as Map).cast<String, dynamic>())).toList();
  }

  @override
  Future<Place> reverse(GeoPoint point) async {
    if (!point.isInIndia) throw ArgumentError('Reverse geocoding is limited to India in this release.');
    _requireToken();
    final uri = Uri.https('api.mapbox.com', '/search/geocode/v6/reverse', {
      'longitude': '${point.longitude}',
      'latitude': '${point.latitude}',
      'country': 'in',
      'access_token': _token,
    });
    final json = await _get(uri);
    final features = json['features'] as List? ?? const [];
    if (features.isEmpty) {
      return Place(id: 'rev-${point.latitude}-${point.longitude}', name: 'Current location', address: 'India', point: point);
    }
    final map = (features.first as Map).cast<String, dynamic>();
    final properties = (map['properties'] as Map).cast<String, dynamic>();
    return Place(
      id: map['id'] as String? ?? 'rev',
      name: properties['name'] as String? ?? 'Current location',
      address: properties['full_address'] as String? ?? properties['place_formatted'] as String? ?? 'India',
      point: point,
    );
  }

  @override
  Future<NavRoute> route(Place origin, Place destination, NavSettings settings) async {
    final options = await routes(origin, destination, settings);
    if (options.isEmpty) throw StateError('No route found');
    return settings.shortestRoute
        ? options.reduce((a, b) => a.distanceMeters < b.distanceMeters ? a : b)
        : options.first;
  }

  @override
  Future<List<NavRoute>> routes(Place origin, Place destination, NavSettings settings) async {
    if (!origin.point.isInIndia || !destination.point.isInIndia) {
      throw ArgumentError('Version 1 routes must start and finish in India.');
    }
    try {
      _requireToken();
      final excludes = [if (settings.avoidHighways) 'motorway', if (settings.avoidTolls) 'toll'].join(',');
      final coordinates = '${origin.point.longitude},${origin.point.latitude};${destination.point.longitude},${destination.point.latitude}';
      final uri = Uri.https('api.mapbox.com', '/directions/v5/mapbox/driving/$coordinates', {
        'steps': 'true',
        'geometries': 'geojson',
        'overview': 'full',
        'voice_instructions': 'true',
        'banner_instructions': 'true',
        'alternatives': 'true',
        'language': 'en',
        if (excludes.isNotEmpty) 'exclude': excludes,
        'access_token': _token,
      });
      final json = await _get(uri);
      final routes = json['routes'] as List? ?? const [];
      if (routes.isEmpty) throw StateError(json['message'] as String? ?? 'No route found');
      final labels = ['Recommended', 'Faster', 'Alternate'];
      final parsed = <NavRoute>[];
      for (var i = 0; i < routes.length; i++) {
        parsed.add(_parseRoute((routes[i] as Map).cast<String, dynamic>(), origin, destination, labels[i.clamp(0, labels.length - 1)]));
      }
      for (final item in parsed) {
        await _store?.cacheRoute(item);
      }
      return parsed;
    } on SocketException {
      return _cachedRoutes(origin, destination);
    } on TimeoutException {
      return _cachedRoutes(origin, destination);
    } on http.ClientException {
      return _cachedRoutes(origin, destination);
    } on StateError catch (error) {
      if (error.message.contains('token')) rethrow;
      return _cachedRoutes(origin, destination);
    }
  }

  List<NavRoute> _cachedRoutes(Place origin, Place destination) {
    final cached = _store?.readCachedRoutes() ?? const <NavRoute>[];
    final matches = cached.where((r) => distanceMeters(r.destination.point, destination.point) < 80).toList();
    if (matches.isEmpty) {
      throw StateError('No internet and no cached route to this destination. Download maps and cache a ride while online.');
    }
    return matches.map((r) => r.copyWith(cached: true)).toList();
  }

  NavRoute _parseRoute(Map<String, dynamic> routeMap, Place origin, Place destination, String label) {
    final points = (((routeMap['geometry'] as Map)['coordinates']) as List)
        .map((p) => GeoPoint((p[1] as num).toDouble(), (p[0] as num).toDouble()))
        .toList();
    final cumulative = cumulativeDistances(points);
    final steps = ((routeMap['legs'] as List).first['steps'] as List);
    final maneuvers = <Maneuver>[];
    for (var index = 0; index < steps.length; index++) {
      final step = (steps[index] as Map).cast<String, dynamic>();
      final maneuver = (step['maneuver'] as Map).cast<String, dynamic>();
      final location = maneuver['location'] as List;
      final point = GeoPoint((location[1] as num).toDouble(), (location[0] as num).toDouble());
      var nearestIndex = 0;
      var nearestDistance = double.infinity;
      for (var i = 0; i < points.length; i++) {
        final d = distanceMeters(point, points[i]);
        if (d < nearestDistance) {
          nearestDistance = d;
          nearestIndex = i;
        }
      }
      final intersections = step['intersections'] as List? ?? const [];
      final lanes = intersections.isEmpty
          ? const <Lane>[]
          : (((intersections.first as Map)['lanes'] as List? ?? const [])
              .map((lane) => Lane(
                    ((lane as Map)['directions'] as List? ?? const []).map((v) => v.toString()).toList(),
                    (lane as Map)['active'] as bool? ?? false,
                  ))
              .toList());
      maneuvers.add(Maneuver(
        id: '${routeMap['distance']}-$index',
        type: _maneuverType(maneuver),
        instruction: maneuver['instruction'] as String? ?? 'Continue',
        point: point,
        atDistance: cumulative[nearestIndex],
        street: step['name'] as String? ?? '',
        lanes: lanes,
      ));
    }
    return NavRoute(
      id: 'route-${DateTime.now().millisecondsSinceEpoch}-$label',
      origin: origin,
      destination: destination,
      points: points,
      maneuvers: maneuvers,
      distanceMeters: (routeMap['distance'] as num).toDouble(),
      durationSeconds: (routeMap['duration'] as num).toDouble(),
      label: label,
    );
  }

  Future<Map<String, dynamic>> _get(Uri uri) async {
    final response = await _client.get(uri).timeout(const Duration(seconds: 15));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw http.ClientException('Map service returned ${response.statusCode}', uri);
    }
    return (jsonDecode(response.body) as Map).cast<String, dynamic>();
  }

  ManeuverType _maneuverType(Map<String, dynamic> maneuver) {
    final type = maneuver['type'] as String? ?? '';
    final modifier = maneuver['modifier'] as String? ?? '';
    if (type == 'arrive') return ManeuverType.arrive;
    if (type == 'depart') return ManeuverType.depart;
    if (type.contains('roundabout') || type.contains('rotary')) return ManeuverType.roundabout;
    if (type == 'fork') return ManeuverType.fork;
    if (type == 'merge') return ManeuverType.merge;
    if (modifier.contains('uturn')) return ManeuverType.uturn;
    if (modifier == 'left') return ManeuverType.left;
    if (modifier == 'right') return ManeuverType.right;
    if (modifier.contains('slight left')) return ManeuverType.slightLeft;
    if (modifier.contains('slight right')) return ManeuverType.slightRight;
    if (modifier.contains('sharp left')) return ManeuverType.sharpLeft;
    if (modifier.contains('sharp right')) return ManeuverType.sharpRight;
    return ManeuverType.straight;
  }
}
