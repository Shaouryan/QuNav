import 'package:flutter/material.dart';
import 'package:flutter_blue_plus/flutter_blue_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/app_controller.dart';
import '../../core/models.dart';

class DeviceScreen extends ConsumerWidget {
  const DeviceScreen({super.key});
  @override Widget build(BuildContext context, WidgetRef ref) {
    final ble = ref.watch(bleRepositoryProvider);
    final debugEnabled = ref.watch(appControllerProvider.select((s) => s.settings.bleDebug || s.settings.developerMode));
    return Scaffold(appBar: AppBar(title: const Text('Device'), leading: BackButton(onPressed: () => context.pop())), body: ListView(padding: const EdgeInsets.all(18), children: [
      StreamBuilder<DeviceSnapshot>(stream: ble.state, initialData: ble.snapshot, builder: (_, snapshot) { final device = snapshot.data!; return Card(child: Padding(padding: const EdgeInsets.all(20), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(device.name, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w600)), const SizedBox(height: 6), Text(device.connection.name.toUpperCase(), style: TextStyle(color: device.connection == DeviceConnection.connected ? const Color(0xff22c55e) : Colors.grey, fontSize: 10)), if (device.error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(device.error!, style: const TextStyle(color: Color(0xffef4444), fontSize: 11))), const SizedBox(height: 20), Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [_info('Battery', '${device.battery ?? 0}%'), _info('RSSI', '${device.rssi ?? '—'}'), _info('MTU', '${device.mtu}')]), const SizedBox(height: 16), Text('Firmware ${device.firmware}\nSerial ${device.serial}', style: const TextStyle(color: Colors.grey, fontSize: 11, height: 1.7)), if (device.connection == DeviceConnection.connected) ...[const SizedBox(height: 16), OutlinedButton(onPressed: ble.disconnect, child: const Text('Disconnect'))]]))); }),
      const SizedBox(height: 14), Row(children: [Expanded(child: FilledButton.icon(onPressed: () => ble.scan(), icon: const Icon(Icons.bluetooth_searching), label: const Text('Scan'))), const SizedBox(width: 10), Expanded(child: OutlinedButton.icon(onPressed: ble.connectSimulation, icon: const Icon(Icons.developer_board), label: const Text('Simulator')))]),
      const SizedBox(height: 25), const Text('DISCOVERED', style: TextStyle(color: Colors.grey, fontSize: 9, letterSpacing: 1.2)),
      StreamBuilder<List<ScanResult>>(stream: ble.results, initialData: const [], builder: (_, snapshot) => Column(children: snapshot.data!.map((result) => ListTile(key: ValueKey(result.device.remoteId.str), title: Text(result.device.platformName.isEmpty ? 'NavPod' : result.device.platformName), subtitle: Text('${result.device.remoteId.str} · ${result.rssi} dBm'), trailing: const Icon(Icons.link), onTap: () => ble.connect(result.device))).toList())),
      if (debugEnabled) const SizedBox(height: 20), if (debugEnabled) ExpansionTile(title: const Text('BLE debug log'), children: [SizedBox(height: 220, child: StreamBuilder<String>(stream: ble.logs, builder: (_, snapshot) => SingleChildScrollView(reverse: true, child: Padding(padding: const EdgeInsets.all(12), child: Text(snapshot.data ?? 'Waiting for packets…', style: const TextStyle(fontFamily: 'monospace', fontSize: 10, color: Colors.grey))))))]),
    ]));
  }
  Widget _info(String label, String value) => Column(children: [Text(value, style: const TextStyle(fontSize: 17)), const SizedBox(height: 4), Text(label, style: const TextStyle(color: Colors.grey, fontSize: 9))]);
}
