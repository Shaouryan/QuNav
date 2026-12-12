import 'dart:convert';
import 'dart:typed_data';

import 'models.dart';

enum PacketType {
  navigation,
  battery,
  status,
  heartbeat,
  acknowledgement,
  firmwareChunk,
  sensor,
  configuration,
  ping,
  keepAlive,
  phoneBattery,
  firmwareVersion,
  telemetry,
  alert,
}

const packetTypeIds = <PacketType, int>{
  PacketType.navigation: 1,
  PacketType.battery: 2,
  PacketType.status: 3,
  PacketType.heartbeat: 4,
  PacketType.acknowledgement: 5,
  PacketType.firmwareChunk: 6,
  PacketType.sensor: 7,
  PacketType.configuration: 8,
  PacketType.ping: 9,
  PacketType.keepAlive: 10,
  PacketType.phoneBattery: 11,
  PacketType.firmwareVersion: 12,
  PacketType.telemetry: 13,
  PacketType.alert: 14,
};

enum OtaCommand { start, data, finish, abort, rollback }

class NavPacket {
  const NavPacket({
    required this.direction,
    required this.turnDistance,
    required this.heading,
    required this.speedKph,
    required this.remainingDistance,
    required this.arrived,
    required this.deviceBattery,
    required this.phoneBattery,
    this.street = '',
    this.nextStreet = '',
    this.etaSeconds = 0,
    this.brightness = 80,
    this.navState = NavigationState.navigating,
    this.alertMask = 0,
    this.geometry = const [],
  });
  final ManeuverType direction;
  final int turnDistance;
  final double heading;
  final double speedKph;
  final int remainingDistance;
  final bool arrived;
  final int deviceBattery;
  final int phoneBattery;
  final String street;
  final String nextStreet;
  final int etaSeconds;
  final int brightness;
  final NavigationState navState;
  final int alertMask;
  final List<GeoPoint> geometry;
}

class WireFrame {
  const WireFrame(this.version, this.type, this.sequence, this.payload);
  final int version;
  final int type;
  final int sequence;
  final Uint8List payload;
}

int crc16(List<int> bytes) {
  var crc = 0xffff;
  for (final byte in bytes) {
    crc ^= byte << 8;
    for (var bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 != 0 ? (crc << 1) ^ 0x1021 : crc << 1;
    }
  }
  return crc & 0xffff;
}

Uint8List frame(PacketType type, int sequence, [List<int> payload = const [], int version = 2]) {
  final data = ByteData(10 + payload.length);
  final result = data.buffer.asUint8List();
  result
    ..[0] = 0x4e
    ..[1] = 0x50
    ..[2] = version
    ..[3] = packetTypeIds[type]!
    ..[4] = 0
    ..[5] = sequence & 0xff;
  data.setUint16(6, payload.length, Endian.little);
  result.setRange(8, 8 + payload.length, payload);
  data.setUint16(8 + payload.length, crc16(result.sublist(2, 8 + payload.length)), Endian.little);
  return result;
}

List<int> _boundedUtf8(String value, int maxBytes) {
  final street = <int>[];
  for (final rune in value.runes) {
    final encoded = utf8.encode(String.fromCharCode(rune));
    if (street.length + encoded.length > maxBytes) break;
    street.addAll(encoded);
  }
  return street;
}

Uint8List encodeNavigation(NavPacket packet, int sequence) {
  final street = _boundedUtf8(packet.street, 31);
  final data = ByteData(17 + street.length);
  data
    ..setUint8(0, packet.direction.index)
    ..setUint32(1, packet.turnDistance.clamp(0, 0xffffffff).toInt(), Endian.little)
    ..setUint16(5, (packet.heading.clamp(0, 359.9) * 10).round(), Endian.little)
    ..setUint16(7, (packet.speedKph.clamp(0, 6553.5) * 10).round(), Endian.little)
    ..setUint32(9, packet.remainingDistance.clamp(0, 0xffffffff).toInt(), Endian.little)
    ..setUint8(13, packet.arrived ? 1 : 0)
    ..setUint8(14, packet.deviceBattery.clamp(0, 100).toInt())
    ..setUint8(15, packet.phoneBattery.clamp(0, 100).toInt())
    ..setUint8(16, street.length);
  final result = data.buffer.asUint8List()..setRange(17, 17 + street.length, street);
  return frame(PacketType.navigation, sequence, result);
}

/// Extended HUD packet. Firmware that only understands v2 navigation can ignore type 13.
Uint8List encodeTelemetry(NavPacket packet, int sequence) {
  final current = _boundedUtf8(packet.street, 31);
  final next = _boundedUtf8(packet.nextStreet, 31);
  final points = packet.geometry.take(16).toList();
  final data = ByteData(12 + current.length + next.length + points.length * 8);
  var offset = 0;
  data
    ..setUint32(offset, packet.etaSeconds.clamp(0, 0xffffffff).toInt(), Endian.little)
    ..setUint8(offset + 4, packet.brightness.clamp(0, 100).toInt())
    ..setUint8(offset + 5, packet.navState.index)
    ..setUint8(offset + 6, packet.alertMask.clamp(0, 255).toInt())
    ..setUint8(offset + 7, current.length)
    ..setUint8(offset + 8, next.length)
    ..setUint8(offset + 9, points.length)
    ..setUint16(offset + 10, 0, Endian.little);
  offset = 12;
  final bytes = data.buffer.asUint8List();
  bytes.setRange(offset, offset + current.length, current);
  offset += current.length;
  bytes.setRange(offset, offset + next.length, next);
  offset += next.length;
  for (final point in points) {
    data.setInt32(offset, (point.latitude * 1e6).round(), Endian.little);
    data.setInt32(offset + 4, (point.longitude * 1e6).round(), Endian.little);
    offset += 8;
  }
  return frame(PacketType.telemetry, sequence, bytes.sublist(0, offset));
}

Uint8List encodeConfiguration({required int brightness, required bool autoBrightness, int sequence = 0}) {
  return frame(PacketType.configuration, sequence, [brightness.clamp(0, 100).toInt(), autoBrightness ? 1 : 0]);
}

Uint8List encodeOtaStart({required int size, required String version, required List<int> sha256, required int sequence}) {
  final versionBytes = _boundedUtf8(version, 31);
  final data = ByteData(38 + versionBytes.length);
  data
    ..setUint8(0, OtaCommand.start.index)
    ..setUint32(1, size, Endian.little)
    ..setUint8(5, versionBytes.length);
  final bytes = data.buffer.asUint8List();
  bytes.setRange(6, 6 + versionBytes.length, versionBytes);
  bytes.setRange(6 + versionBytes.length, 38 + versionBytes.length, sha256.take(32));
  return frame(PacketType.firmwareChunk, sequence, bytes.sublist(0, 38 + versionBytes.length));
}

Uint8List encodeOtaData({required int offset, required List<int> chunk, required int sequence}) {
  final data = ByteData(5 + chunk.length);
  data
    ..setUint8(0, OtaCommand.data.index)
    ..setUint32(1, offset, Endian.little);
  final bytes = data.buffer.asUint8List()..setRange(5, 5 + chunk.length, chunk);
  return frame(PacketType.firmwareChunk, sequence, bytes);
}

Uint8List encodeOtaFinish({required List<int> sha256, required int sequence}) {
  return frame(PacketType.firmwareChunk, sequence, [OtaCommand.finish.index, ...sha256.take(32)]);
}

Uint8List encodeOtaAbort(int sequence) => frame(PacketType.firmwareChunk, sequence, [OtaCommand.abort.index]);
Uint8List encodeOtaRollback(int sequence) => frame(PacketType.firmwareChunk, sequence, [OtaCommand.rollback.index]);

int alertMask({
  bool offRoute = false,
  bool gpsWeak = false,
  bool bleWeak = false,
  bool lowDeviceBattery = false,
  bool lowPhoneBattery = false,
  bool arriving = false,
}) {
  var mask = 0;
  if (offRoute) mask |= 1 << 0;
  if (gpsWeak) mask |= 1 << 1;
  if (bleWeak) mask |= 1 << 2;
  if (lowDeviceBattery) mask |= 1 << 3;
  if (lowPhoneBattery) mask |= 1 << 4;
  if (arriving) mask |= 1 << 5;
  return mask;
}

WireFrame decodeFrame(List<int> bytes) {
  if (bytes.length < 10 || bytes[0] != 0x4e || bytes[1] != 0x50) throw const FormatException('Invalid NavPod sync');
  final version = bytes[2];
  if (version != 1 && version != 2) throw FormatException('Unsupported protocol v$version');
  final data = ByteData.sublistView(Uint8List.fromList(bytes));
  final length = data.getUint16(6, Endian.little);
  if (bytes.length != length + 10) throw const FormatException('Truncated packet');
  if (data.getUint16(8 + length, Endian.little) != crc16(bytes.sublist(2, 8 + length))) throw const FormatException('CRC mismatch');
  return WireFrame(version, bytes[3], bytes[5], Uint8List.fromList(bytes.sublist(8, 8 + length)));
}

NavPacket decodeNavigation(List<int> bytes) {
  final f = decodeFrame(bytes);
  if (f.type != 1) throw const FormatException('Not navigation');
  final d = ByteData.sublistView(f.payload);
  if (f.version == 1) {
    if (f.payload.length < 8 || f.payload.length < 8 + d.getUint8(7)) throw const FormatException('Malformed v1 packet');
    const legacyDirections = [
      ManeuverType.straight,
      ManeuverType.left,
      ManeuverType.right,
      ManeuverType.slightLeft,
      ManeuverType.slightRight,
      ManeuverType.sharpLeft,
      ManeuverType.sharpRight,
      ManeuverType.uturn,
      ManeuverType.merge,
      ManeuverType.roundabout,
      ManeuverType.arrive,
      ManeuverType.depart,
    ];
    return NavPacket(
      direction: legacyDirections[d.getUint8(0).clamp(0, 11).toInt()],
      turnDistance: d.getUint16(1, Endian.little),
      heading: 0,
      speedKph: 0,
      remainingDistance: d.getUint16(1, Endian.little),
      arrived: false,
      deviceBattery: d.getUint8(6),
      phoneBattery: 0,
      street: utf8.decode(f.payload.sublist(8, 8 + d.getUint8(7))),
    );
  }
  if (f.payload.length < 17 || f.payload.length < 17 + d.getUint8(16)) throw const FormatException('Malformed v2 packet');
  return NavPacket(
    direction: ManeuverType.values[d.getUint8(0).clamp(0, ManeuverType.values.length - 1).toInt()],
    turnDistance: d.getUint32(1, Endian.little),
    heading: d.getUint16(5, Endian.little) / 10,
    speedKph: d.getUint16(7, Endian.little) / 10,
    remainingDistance: d.getUint32(9, Endian.little),
    arrived: d.getUint8(13) == 1,
    deviceBattery: d.getUint8(14),
    phoneBattery: d.getUint8(15),
    street: utf8.decode(f.payload.sublist(17, 17 + d.getUint8(16))),
  );
}

Uint8List acknowledgement(int sequence, [bool accepted = true]) => frame(PacketType.acknowledgement, sequence, [accepted ? 1 : 0]);
Uint8List heartbeat(int sequence) => frame(PacketType.heartbeat, sequence, [DateTime.now().millisecondsSinceEpoch ~/ 1000 & 0xff]);
