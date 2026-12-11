import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/app_controller.dart';
import '../../core/geo.dart';
import '../../core/models.dart';
import '../../widgets/tft_display.dart';

class NavigationScreen extends ConsumerWidget {
  const NavigationScreen({super.key});
  @override Widget build(BuildContext context, WidgetRef ref) {
    final snapshot = ref.watch(navigationControllerProvider); final metric = ref.watch(appControllerProvider.select((s) => s.settings.metric));
    ref.listen<NavigationSnapshot>(navigationControllerProvider, (previous, next) {
      if (next.arrived && previous?.arrived != true) Timer(const Duration(seconds: 3), () async { await ref.read(navigationControllerProvider.notifier).stop(); if (context.mounted) context.go('/'); });
    });
    if (snapshot.route == null) return Scaffold(backgroundColor: const Color(0xff222222), body: Center(child: FilledButton(onPressed: () => context.go('/'), child: const Text('No active route · Home'))));
    return Scaffold(backgroundColor: const Color(0xff222222), body: PageView(children: [
      ColoredBox(color: const Color(0xff222222), child: Center(child: TftDisplay(snapshot: snapshot, metric: metric))),
      _StatsPage(snapshot: snapshot, metric: metric),
      const _RideControls(),
    ]));
  }
}
class _StatsPage extends ConsumerWidget { const _StatsPage({required this.snapshot, required this.metric}); final NavigationSnapshot snapshot; final bool metric; @override Widget build(BuildContext context, WidgetRef ref) => SafeArea(child: Padding(padding: const EdgeInsets.all(24), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Ride stats', style: TextStyle(fontSize: 25, fontWeight: FontWeight.w600)), const Spacer(), Center(child: Text(snapshot.speedKph.round().toString(), style: const TextStyle(fontSize: 82, fontWeight: FontWeight.w400))), Center(child: Text(metric ? 'km/h' : 'mph', style: const TextStyle(color: Colors.grey))), const Spacer(), Row(mainAxisAlignment: MainAxisAlignment.spaceAround, children: [_stat('Remaining', formatDistance(snapshot.remainingMeters, metric)), _stat('Ride time', '${snapshot.elapsedSeconds ~/ 60} min'), _stat('GPS', snapshot.accuracy == null ? '—' : '±${snapshot.accuracy!.round()} m')]), const SizedBox(height: 35), LinearProgressIndicator(value: snapshot.route == null ? 0.0 : snapshot.progressMeters / snapshot.route!.distanceMeters), const SizedBox(height: 15), Text(snapshot.simulating ? 'SIMULATION · 6×' : snapshot.offRoute ? 'OFF ROUTE · RECALCULATING' : 'LIVE GPS', style: const TextStyle(color: Colors.grey, fontSize: 10)), const SizedBox(height: 20)]))); }
  Widget _stat(String label, String value) => Column(children: [Text(value, style: const TextStyle(fontSize: 17)), const SizedBox(height: 6), Text(label, style: const TextStyle(color: Colors.grey, fontSize: 10))]); }
class _RideControls extends ConsumerWidget { const _RideControls(); @override Widget build(BuildContext context, WidgetRef ref) { final snapshot = ref.watch(navigationControllerProvider); return SafeArea(child: Padding(padding: const EdgeInsets.all(24), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Navigation', style: TextStyle(fontSize: 25, fontWeight: FontWeight.w600)), const Spacer(), FilledButton.icon(onPressed: () => snapshot.paused ? ref.read(navigationControllerProvider.notifier).resume() : ref.read(navigationControllerProvider.notifier).pause(), icon: Icon(snapshot.paused ? Icons.play_arrow : Icons.pause), label: Text(snapshot.paused ? 'Resume navigation' : 'Pause navigation'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54))), const SizedBox(height: 12), OutlinedButton.icon(onPressed: () async { await ref.read(navigationControllerProvider.notifier).stop(); if (context.mounted) context.go('/'); }, icon: const Icon(Icons.stop), label: const Text('End navigation'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(54))), const Spacer(), const Center(child: Text('Swipe left or right to return to the road', style: TextStyle(color: Colors.grey, fontSize: 10))), const SizedBox(height: 12)]))); } }
