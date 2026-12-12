import 'dart:async';
import 'dart:collection';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:flutter_blue_plus/flutter_blue_plus.dart';

import '../../core/models.dart';
import '../../core/permissions.dart';
import '../../core/protocol.dart';

const navPodService = '7a4e0001-6f70-4d31-9a52-4e6176506f64';
const navigationCharacteristic = '7a4e0002-6f70-4d31-9a52-4e6176506f64';
const statusCharacteristic = '7a4e0003-6f70-4d31-9a52-4e6176506f64';
const ackCharacteristic = '7a4e0004-6f70-4d31-9a52-4e6176506f64';
const configCharacteristic = '7a4e0005-6f70-4d31-9a52-4e6176506f64';
const otaCharacteristic = '7a4e0006-6f70-4d31-9a52-4e6176506f64';

class BleRepository {
  BleRepository(this._permissions);
  final AppPermissions _permissions;
  final _state = StreamController<DeviceSnapshot>.broadcast();
  final _results = StreamController<List<ScanResult>>.broadcast();
  final _logs = StreamController<String>.broadcast();
  final _pendingAck = <int, Completer<void>>{};
  final _queue = ListQueue<_QueuedWrite>();
  final _subscriptions = <StreamSubscription<dynamic>>[];
  BluetoothDevice? _device;
  BluetoothCharacteristic? _navigation;
  BluetoothCharacteristic? _configuration;
  BluetoothCharacteristic? _ota;
  DeviceSnapshot _snapshot = const DeviceSnapshot();
  Timer? _telemetryTimer, _keepAliveTimer, _reconnectTimer;
  bool _manualDisconnect = false, _pumping = false, _autoReconnect = true, _idle = false;
  int _sequence = 0, _reconnectAttempts = 0;

  Stream<DeviceSnapshot> get state => _state.stream;
  Stream<List<ScanResult>> get results => _results.stream;
  Stream<String> get logs => _logs.stream;
  DeviceSnapshot get snapshot => _snapshot;
  void setAutoReconnect(bool value) => _autoReconnect = value;
  void setIdle(bool idle) => _idle = idle;

  void _emit(DeviceSnapshot value) {
    _snapshot = value;
    _state.add(value);
  }

  void _log(String value) => _logs.add('${DateTime.now().toIso8601String()}  $value');

  Future<void> scan() async {
    await _permissions.ensureBle();
    _emit(_snapshot.copyWith(connection: DeviceConnection.scanning, clearError: true));
    final subscription = FlutterBluePlus.onScanResults.listen(_results.add);
    FlutterBluePlus.cancelWhenScanComplete(subscription);
    _subscriptions.add(subscription);
    try {
      await FlutterBluePlus.adapterState.where((s) => s == BluetoothAdapterState.on).first.timeout(const Duration(seconds: 8));
      await FlutterBluePlus.startScan(
        withServices: [Guid(navPodService)],
        withNames: const ['NavPod', 'NavPod One'],
        timeout: const Duration(seconds: 12),
        androidUsesFineLocation: false,
      );
    } catch (error) {
      _emit(_snapshot.copyWith(connection: DeviceConnection.disconnected, error: '$error'));
      rethrow;
    }
  }

  Future<void> stopScan() async {
    await FlutterBluePlus.stopScan();
    if (_snapshot.connection == DeviceConnection.scanning) _emit(_snapshot.copyWith(connection: DeviceConnection.disconnected));
  }

  Future<void> connect(BluetoothDevice device) async {
    await stopScan();
    _manualDisconnect = false;
    _reconnectTimer?.cancel();
    _device = device;
    _emit(DeviceSnapshot(connection: DeviceConnection.connecting, name: device.platformName.isEmpty ? 'NavPod' : device.platformName, id: device.remoteId.str));
    _subscriptions.add(device.connectionState.listen(_connectionChanged));
    await device.connect(timeout: const Duration(seconds: 15), mtu: null);
  }

  Future<void> reconnectLast() async {
    final device = _device;
    if (device == null) throw StateError('No previous NavPod to reconnect.');
    await connect(device);
  }

  Future<void> _connectionChanged(BluetoothConnectionState connection) async {
    if (connection == BluetoothConnectionState.connected) {
      try {
        await _configure();
      } catch (error) {
        _emit(_snapshot.copyWith(connection: DeviceConnection.disconnected, error: 'Device setup failed: $error'));
      }
      return;
    }
    _navigation = null;
    _configuration = null;
    _ota = null;
    _telemetryTimer?.cancel();
    _keepAliveTimer?.cancel();
    _emit(_snapshot.copyWith(connection: DeviceConnection.disconnected, rssi: null));
    if (!_manualDisconnect && _autoReconnect && _device != null && _reconnectAttempts < 5) {
      _reconnectAttempts++;
      final attempt = _reconnectAttempts;
      _emit(_snapshot.copyWith(connection: DeviceConnection.reconnecting));
      _reconnectTimer = Timer(Duration(milliseconds: (700 * (1 << attempt)).clamp(0, 12000).toInt()), () async {
        try {
          await _device!.connect(timeout: const Duration(seconds: 12), mtu: null);
        } catch (error) {
          if (attempt == 5) _emit(_snapshot.copyWith(connection: DeviceConnection.disconnected, error: 'Reconnect failed: $error'));
        }
      });
    }
  }

  Future<void> _configure() async {
    final device = _device!;
    if (Platform.isAndroid) {
      final mtu = await device.requestMtu(247);
      await device.requestConnectionPriority(connectionPriorityRequest: ConnectionPriority.high);
      _emit(_snapshot.copyWith(mtu: mtu));
    }
    final services = await device.discoverServices();
    BluetoothService? service;
    for (final candidate in services) {
      if (candidate.uuid == Guid(navPodService)) service = candidate;
    }
    if (service == null) throw StateError('NavPod service was not found');
    for (final characteristic in service.characteristics) {
      if (characteristic.uuid == Guid(navigationCharacteristic)) _navigation = characteristic;
      if (characteristic.uuid == Guid(configCharacteristic)) _configuration = characteristic;
      if (characteristic.uuid == Guid(otaCharacteristic)) _ota = characteristic;
      if (characteristic.uuid == Guid(ackCharacteristic) || characteristic.uuid == Guid(statusCharacteristic)) {
        await characteristic.setNotifyValue(true);
        _subscriptions.add(characteristic.lastValueStream.listen(_receive));
      }
    }
    if (_navigation == null) throw StateError('Navigation characteristic is unavailable');
    var battery = _snapshot.battery, firmware = '—', serial = '—';
    try {
      final batteryService = services.firstWhere((s) => s.uuid == Guid('180F'));
      final characteristic = batteryService.characteristics.firstWhere((c) => c.uuid == Guid('2A19'));
      final value = await characteristic.read();
      if (value.isNotEmpty) battery = value.first;
      await characteristic.setNotifyValue(true);
      _subscriptions.add(characteristic.lastValueStream.listen((v) {
        if (v.isNotEmpty) _emit(_snapshot.copyWith(battery: v.first));
      }));
    } on StateError {
      /* Custom battery packets remain supported. */
    }
    try {
      final info = services.firstWhere((s) => s.uuid == Guid('180A'));
      for (final c in info.characteristics) {
        if (c.uuid == Guid('2A26')) firmware = utf8.decode(await c.read()).replaceAll('\u0000', '');
        if (c.uuid == Guid('2A25')) serial = utf8.decode(await c.read()).replaceAll('\u0000', '');
      }
    } on StateError {
      /* Optional standard Device Information Service. */
    }
    _reconnectAttempts = 0;
    _emit(_snapshot.copyWith(
      connection: DeviceConnection.connected,
      name: device.platformName.isEmpty ? 'NavPod' : device.platformName,
      battery: battery,
      firmware: firmware,
      serial: serial,
      clearError: true,
    ));
    _startTelemetry();
  }

  void _startTelemetry() {
    _telemetryTimer?.cancel();
    _keepAliveTimer?.cancel();
    _telemetryTimer = Timer.periodic(const Duration(seconds: 4), (_) async {
      if (_device?.isConnected ?? false) {
        try {
          _emit(_snapshot.copyWith(rssi: await _device!.readRssi()));
        } catch (_) {/* Link state stream handles loss. */}
      }
    });
    _keepAliveTimer = Timer.periodic(Duration(seconds: _idle ? 30 : 15), (_) => enqueue(PacketType.keepAlive));
  }

  void _receive(List<int> bytes) {
    if (bytes.isEmpty) return;
    try {
      final packet = decodeFrame(bytes);
      _log('RX type=${packet.type} seq=${packet.sequence} bytes=${bytes.length}');
      if (packet.type == packetTypeIds[PacketType.acknowledgement]) {
        _pendingAck.remove(packet.sequence)?.complete();
      } else if (packet.type == packetTypeIds[PacketType.battery] && packet.payload.isNotEmpty) {
        _emit(_snapshot.copyWith(battery: packet.payload.first));
      } else if (packet.type == packetTypeIds[PacketType.status] && packet.payload.length >= 9) {
        final data = ByteData.sublistView(packet.payload);
        _emit(_snapshot.copyWith(
          battery: packet.payload.first,
          storageUsedBytes: data.getUint32(1, Endian.little),
          storageTotalBytes: data.getUint32(5, Endian.little),
        ));
      }
    } on FormatException catch (error) {
      _log('RX rejected: ${error.message}');
    }
  }

  Future<void> sendNavigation(NavPacket packet) async {
    final sequence = _sequence++ & 0xff;
    await _enqueueBytes(encodeNavigation(packet, sequence), sequence);
    final telemetrySeq = _sequence++ & 0xff;
    await _enqueueBytes(encodeTelemetry(packet, telemetrySeq), telemetrySeq);
  }

  Future<void> sendBrightness({required int brightness, required bool auto}) async {
    final sequence = _sequence++ & 0xff;
    await _enqueueBytes(encodeConfiguration(brightness: brightness, autoBrightness: auto, sequence: sequence), sequence, characteristic: _configuration);
  }

  Future<void> enqueue(PacketType type, [List<int> payload = const []]) async {
    final sequence = _sequence++ & 0xff;
    await _enqueueBytes(frame(type, sequence, payload), sequence);
  }

  Future<void> transferFirmware({
    required List<int> bytes,
    required String version,
    required String sha256,
    void Function(double progress)? onProgress,
  }) async {
    if (_snapshot.simulated) {
      for (var i = 0; i <= 10; i++) {
        await Future<void>.delayed(const Duration(milliseconds: 80));
        onProgress?.call(i / 10);
      }
      _log('SIM OTA $version ${bytes.length} bytes sha=$sha256');
      return;
    }
    final digest = sha256Bytes(sha256);
    final startSeq = _sequence++ & 0xff;
    await _enqueueBytes(encodeOtaStart(size: bytes.length, version: version, sha256: digest, sequence: startSeq), startSeq, characteristic: _ota);
    final chunkSize = (_snapshot.mtu - 12).clamp(20, 180);
    for (var offset = 0; offset < bytes.length; offset += chunkSize) {
      final end = (offset + chunkSize).clamp(0, bytes.length);
      final seq = _sequence++ & 0xff;
      await _enqueueBytes(encodeOtaData(offset: offset, chunk: bytes.sublist(offset, end), sequence: seq), seq, characteristic: _ota);
      onProgress?.call(end / bytes.length);
    }
    final finishSeq = _sequence++ & 0xff;
    await _enqueueBytes(encodeOtaFinish(sha256: digest, sequence: finishSeq), finishSeq, characteristic: _ota);
  }

  Future<void> rollbackFirmware() async {
    final sequence = _sequence++ & 0xff;
    await _enqueueBytes(encodeOtaRollback(sequence), sequence, characteristic: _ota);
  }

  List<int> sha256Bytes(String hex) {
    final clean = hex.replaceAll(RegExp(r'[^0-9a-fA-F]'), '');
    if (clean.length != 64) return sha256.convert(utf8.encode(hex)).bytes;
    return [for (var i = 0; i < 64; i += 2) int.parse(clean.substring(i, i + 2), radix: 16)];
  }

  Future<void> _enqueueBytes(List<int> bytes, int sequence, {BluetoothCharacteristic? characteristic}) {
    final completer = Completer<void>();
    _queue.add(_QueuedWrite(Uint8List.fromList(bytes), sequence, completer, characteristic));
    _pump();
    return completer.future;
  }

  Future<void> _pump() async {
    if (_pumping) return;
    _pumping = true;
    while (_queue.isNotEmpty) {
      final item = _queue.removeFirst();
      try {
        if (_snapshot.simulated) {
          await Future<void>.delayed(const Duration(milliseconds: 8));
          _log('SIM TX seq=${item.sequence} bytes=${item.bytes.length}');
        } else {
          final characteristic = item.characteristic ?? _navigation;
          if (characteristic == null || !(_device?.isConnected ?? false)) throw StateError('NavPod is not connected');
          for (var attempt = 0; attempt < 3; attempt++) {
            final ack = Completer<void>();
            _pendingAck[item.sequence] = ack;
            await characteristic.write(item.bytes, withoutResponse: false, timeout: 2);
            try {
              await ack.future.timeout(const Duration(milliseconds: 900));
              break;
            } on TimeoutException {
              _pendingAck.remove(item.sequence);
              if (attempt == 2) rethrow;
            }
          }
          _log('TX ACK seq=${item.sequence} bytes=${item.bytes.length}');
        }
        item.completer.complete();
      } catch (error) {
        item.completer.completeError(error);
        _log('TX failed seq=${item.sequence}: $error');
      }
    }
    _pumping = false;
  }

  Future<void> connectSimulation() async {
    _manualDisconnect = false;
    _emit(const DeviceSnapshot(
      connection: DeviceConnection.connected,
      name: 'NavPod Simulator',
      id: 'SIM-C6-001',
      rssi: -48,
      battery: 84,
      firmware: '2.0.0-sim',
      serial: 'SIM-C6-001',
      simulated: true,
      storageUsedBytes: 12 * 1024 * 1024,
      storageTotalBytes: 32 * 1024 * 1024,
    ));
    _keepAliveTimer?.cancel();
    _keepAliveTimer = Timer.periodic(const Duration(seconds: 15), (_) => _log('SIM heartbeat ${heartbeat(_sequence++).length} bytes'));
  }

  void setSimulatedBattery(int battery) {
    if (_snapshot.simulated) _emit(_snapshot.copyWith(battery: battery.clamp(0, 100).toInt()));
  }

  Future<void> pair() async {
    if (Platform.isAndroid && _device != null) await _device!.createBond();
  }

  Future<void> rename(String name) async {
    final trimmed = name.trim();
    if (trimmed.isEmpty) return;
    _emit(_snapshot.copyWith(name: trimmed));
    final sequence = _sequence++ & 0xff;
    await _enqueueBytes(frame(PacketType.configuration, sequence, [0x52, ...utf8.encode(trimmed)]), sequence, characteristic: _configuration);
  }

  Future<void> forget() async {
    if (Platform.isAndroid && _device != null) {
      try {
        await _device!.removeBond();
      } catch (_) {/* Bond may already be gone. */}
    }
    await disconnect();
    _device = null;
  }

  Future<void> disconnect() async {
    _manualDisconnect = true;
    _reconnectTimer?.cancel();
    _telemetryTimer?.cancel();
    _keepAliveTimer?.cancel();
    if (_device != null) await _device!.disconnect();
    _emit(_snapshot.copyWith(connection: DeviceConnection.disconnected, simulated: false, rssi: null));
  }

  Future<void> dispose() async {
    await disconnect();
    for (final subscription in _subscriptions) {
      await subscription.cancel();
    }
    for (final pending in _pendingAck.values) {
      pending.completeError(StateError('BLE repository disposed'));
    }
    await _state.close();
    await _results.close();
    await _logs.close();
  }
}

class _QueuedWrite {
  const _QueuedWrite(this.bytes, this.sequence, this.completer, this.characteristic);
  final Uint8List bytes;
  final int sequence;
  final Completer<void> completer;
  final BluetoothCharacteristic? characteristic;
}
