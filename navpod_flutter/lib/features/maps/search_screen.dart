import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/app_controller.dart';
import '../../core/geo.dart';
import '../../core/models.dart';
import '../simulation/sample_route.dart';

class SearchScreen extends ConsumerStatefulWidget { const SearchScreen({super.key}); @override ConsumerState<SearchScreen> createState() => _SearchScreenState(); }
class _SearchScreenState extends ConsumerState<SearchScreen> {
  final _query = TextEditingController(); Timer? _debounce; List<Place> _results = const []; bool _loading = false; String? _error;
  static final popular = [const Place(id:'pune',name:'Pune',address:'Maharashtra, India',point:GeoPoint(18.5204,73.8567)),const Place(id:'mumbai',name:'Mumbai',address:'Maharashtra, India',point:GeoPoint(19.076,72.8777)),const Place(id:'delhi',name:'Delhi',address:'Delhi, India',point:GeoPoint(28.6139,77.209)),const Place(id:'bengaluru',name:'Bengaluru',address:'Karnataka, India',point:GeoPoint(12.9716,77.5946)),const Place(id:'hyderabad',name:'Hyderabad',address:'Telangana, India',point:GeoPoint(17.385,78.4867))];
  @override void dispose() { _debounce?.cancel(); _query.dispose(); super.dispose(); }
  void _changed(String value) { _debounce?.cancel(); _debounce = Timer(const Duration(milliseconds: 450), () => _search(value)); }
  Future<void> _search(String value) async {
    if (value.trim().length < 2) { setState(() { _results = []; _error = null; }); return; }
    setState(() { _loading = true; _error = null; });
    try { final results = await ref.read(mapsRepositoryProvider).search(value, ref.read(appControllerProvider).origin); if (mounted) setState(() => _results = results); }
    catch (error) { if (mounted) setState(() { _error = '$error'; _results = []; }); }
    finally { if (mounted) setState(() => _loading = false); }
  }
  Future<void> _select(Place place) async {
    final app = ref.read(appControllerProvider.notifier); await app.addRecent(place);
    setState(() => _loading = true);
    try {
      final origin = Place(id: 'origin', name: 'Current start', address: 'Route origin', point: ref.read(appControllerProvider).origin);
      final route = await ref.read(mapsRepositoryProvider).route(origin, place, ref.read(appControllerProvider).settings);
      if (mounted) _showRoute(route);
    } catch (error) { if (mounted) setState(() => _error = '$error'); }
    finally { if (mounted) setState(() => _loading = false); }
  }
  void _showRoute(NavRoute route) {
    showModalBottomSheet<void>(context: context, backgroundColor: const Color(0xff141414), showDragHandle: true, builder: (sheetContext) => SafeArea(child: Padding(padding: const EdgeInsets.all(22), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(route.destination.name, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w600)), const SizedBox(height: 5), Text(route.destination.address, style: const TextStyle(color: Colors.grey, fontSize: 12)), const SizedBox(height: 20), Text('${formatDistance(route.distanceMeters, true)}  ·  ${(route.durationSeconds / 60).round()} min', style: const TextStyle(fontSize: 16)), const SizedBox(height: 22),
      FilledButton.icon(onPressed: () => _start(route, ref.read(appControllerProvider).settings.simulation), icon: const Icon(Icons.navigation), label: Text(ref.read(appControllerProvider).settings.simulation ? 'Start simulated navigation' : 'Start GPS navigation'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52))), const SizedBox(height: 9), OutlinedButton.icon(onPressed: () => _start(route, true), icon: const Icon(Icons.play_arrow), label: const Text('Simulate this route'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52))),
    ]))));
  }
  Future<void> _start(NavRoute route, bool simulate) async {
    Navigator.pop(context);
    try { await ref.read(navigationControllerProvider.notifier).start(route, simulate: simulate); if (mounted) context.go('/navigation'); }
    catch (error) { if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error'))); }
  }
  @override Widget build(BuildContext context) {
    final app = ref.watch(appControllerProvider);
    return Scaffold(appBar: AppBar(title: const Text('Search'), leading: BackButton(onPressed: () => context.pop())), body: ListView(padding: const EdgeInsets.all(18), children: [
      TextField(controller: _query, onChanged: _changed, autofocus: true, style: const TextStyle(fontSize: 17), decoration: InputDecoration(hintText: 'Search in India', prefixIcon: const Icon(Icons.search), suffixIcon: _loading ? const Padding(padding: EdgeInsets.all(14), child: CircularProgressIndicator(strokeWidth: 2)) : null, filled: true, fillColor: const Color(0xff171717), border: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: BorderSide.none))), const SizedBox(height: 10), const Text('INDIA ONLY · ADDRESSES, VILLAGES, PIN CODES & COORDINATES', style: TextStyle(color: Colors.grey, fontSize: 8, letterSpacing: .7)),
      if (_error != null) Padding(padding: const EdgeInsets.symmetric(vertical: 16), child: Text(_error!, style: const TextStyle(color: Color(0xfff59e0b), fontSize: 12))),
      ..._results.map((place) => ListTile(key: ValueKey(place.id), leading: const Icon(Icons.place_outlined), title: Text(place.name), subtitle: Text(place.address, maxLines: 2), onTap: () => _select(place))),
      if (_results.isEmpty && _query.text.length < 2) ...[
        if (app.recent.isNotEmpty) ...[const _Label('RECENT SEARCHES'), ...app.recent.map((place) => ListTile(leading: const Icon(Icons.history), title: Text(place.name), subtitle: Text(place.address), onTap: () => _select(place)))],
        const _Label('FAVORITES'), if (app.favorites.isEmpty) const Padding(padding: EdgeInsets.all(20), child: Center(child: Text('No favorite places yet', style: TextStyle(color: Colors.grey)))) else ...app.favorites.map((place) => ListTile(leading: const Icon(Icons.favorite_border), title: Text(place.name), subtitle: Text(place.address), onTap: () => _select(place))),
        const _Label('POPULAR IN INDIA'), Wrap(spacing: 8, runSpacing: 8, children: popular.map((place) => ActionChip(label: Text(place.name), onPressed: () => _select(place))).toList()),
        const SizedBox(height: 24), Card(child: ListTile(leading: const Icon(Icons.route, color: Color(0xff60a5fa)), title: const Text('Simulation ride'), subtitle: const Text('Indiranagar to MG Road · no token or hardware'), onTap: () => _showRoute(createSimulationRoute()))),
      ],
    ]));
  }
}
class _Label extends StatelessWidget { const _Label(this.value); final String value; @override Widget build(BuildContext context) => Padding(padding: const EdgeInsets.fromLTRB(4,26,4,9), child: Text(value, style: const TextStyle(color: Colors.grey, fontSize: 9, letterSpacing: 1.1))); }
