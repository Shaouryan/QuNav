import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import '../features/bluetooth/ble_repository.dart';
import '../features/maps/mapbox_repository.dart';
import '../features/navigation/location_repository.dart';
import '../features/navigation/navigation_controller.dart';
import 'models.dart';
import 'permissions.dart';
import 'storage.dart';

class AppState {
  const AppState({required this.settings, this.recent = const [], this.favorites = const [], this.origin = const GeoPoint(12.9719,77.6412), this.ready = false});
  final NavSettings settings;
  final List<Place> recent;
  final List<Place> favorites;
  final GeoPoint origin;
  final bool ready;
  AppState copyWith({NavSettings? settings, List<Place>? recent, List<Place>? favorites, GeoPoint? origin, bool? ready}) => AppState(settings: settings ?? this.settings, recent: recent ?? this.recent, favorites: favorites ?? this.favorites, origin: origin ?? this.origin, ready: ready ?? this.ready);
}
class AppController extends StateNotifier<AppState> {
  AppController(this._store) : super(const AppState(settings: NavSettings()));
  final LocalStore _store;
  Future<void> initialize() async {
    final settings = await _store.readSettings();
    state = state.copyWith(settings: settings, recent: _store.readPlaces('recent'), favorites: _store.readPlaces('favorites'), ready: true);
  }
  Future<void> updateSettings(NavSettings settings) async { state = state.copyWith(settings: settings); await _store.saveSettings(settings); }
  Future<void> addRecent(Place place) async { final items = [place.copyWith(kind: PlaceKind.recent), ...state.recent.where((p) => p.id != place.id)].take(8).toList(); state = state.copyWith(recent: items); await _store.savePlaces('recent', items); }
  Future<void> toggleFavorite(Place place) async { final exists = state.favorites.any((p) => p.id == place.id); final items = exists ? state.favorites.where((p) => p.id != place.id).toList() : [...state.favorites, place.copyWith(kind: PlaceKind.favorite)]; state = state.copyWith(favorites: items); await _store.savePlaces('favorites', items); }
}

final localStoreProvider = Provider<LocalStore>((ref) => throw UnimplementedError('Initialized in main'));
final appControllerProvider = StateNotifierProvider<AppController, AppState>((ref) => AppController(ref.watch(localStoreProvider)));
final permissionsProvider = Provider((ref) => AppPermissions());
final mapsRepositoryProvider = Provider<MapsRepository>((ref) => MapboxRepository(http.Client(), ref.watch(appControllerProvider.select((s) => s.settings.mapboxToken))));
final bleRepositoryProvider = Provider<BleRepository>((ref) {
  final repository = BleRepository(ref.watch(permissionsProvider));
  ref.listen(appControllerProvider.select((s) => s.settings.autoReconnect), (_, value) => repository.setAutoReconnect(value));
  ref.onDispose(repository.dispose);
  return repository;
});
final navigationControllerProvider = StateNotifierProvider<NavigationController, NavigationSnapshot>((ref) => NavigationController(LocationRepository(), ref.watch(permissionsProvider), ref.watch(bleRepositoryProvider), () => ref.read(mapsRepositoryProvider), () => ref.read(appControllerProvider).settings));
