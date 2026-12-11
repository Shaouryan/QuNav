import 'package:flutter_test/flutter_test.dart';
import 'package:navpod/core/models.dart';
import 'package:navpod/core/protocol.dart';
void main() {
  test('v2 navigation round trip preserves rider telemetry', () {
    final packet = NavPacket(direction: ManeuverType.slightRight, turnDistance: 240, heading: 274.8, speedKph: 43.2, remainingDistance: 12840, arrived: false, deviceBattery: 84, phoneBattery: 67, street: 'MG Road');
    final decoded = decodeNavigation(encodeNavigation(packet, 42));
    expect(decoded.direction, packet.direction); expect(decoded.turnDistance, 240); expect(decoded.heading, closeTo(274.8, .01)); expect(decoded.speedKph, closeTo(43.2, .01)); expect(decoded.remainingDistance, 12840); expect(decoded.deviceBattery, 84); expect(decoded.phoneBattery, 67); expect(decoded.street, 'MG Road'); expect(decodeFrame(encodeNavigation(packet, 42)).sequence, 42);
  });
  test('CRC rejects a changed payload', () { final bytes = encodeNavigation(const NavPacket(direction: ManeuverType.left, turnDistance: 100, heading: 0, speedKph: 0, remainingDistance: 1000, arrived: false, deviceBattery: 80, phoneBattery: 60), 1); bytes[10] ^= 1; expect(() => decodeNavigation(bytes), throwsFormatException); });
}
