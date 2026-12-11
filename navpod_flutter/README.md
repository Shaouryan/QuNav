# NavPod Flutter

Native Android/iOS companion for the NavPod ESP32-C6. The existing React prototype remains unchanged in the repository root; this directory is an independent Flutter shell that preserves its routing, protocol and TFT design.

## Architecture

- `lib/core`: immutable domain models, segment projection, CRC16 protocol, secure/local persistence, permissions and Riverpod composition.
- `lib/features/maps`: India-only Mapbox Geocoding v6 + Directions v5 adapter behind `MapsRepository`.
- `lib/features/navigation`: GPS/background location, turn engine, pause/resume, arrival, wrong-turn recovery and TTS.
- `lib/features/bluetooth`: Flutter Blue Plus transport, ACK queue/retries, MTU, RSSI, battery, recovery and debug logs.
- `lib/features/simulation`: no-token/no-hardware route and 100 ms simulated movement.
- `lib/widgets/tft_display.dart`: allocation-conscious CustomPainter for the 128×160 display. No map tiles or status UI on page one.

State flows one way: GPS/simulation → NavigationController → immutable NavigationSnapshot → TFT and BLE packet queue. Mapbox is used for Indian geocoding/routing, not for map rendering. Global providers can be added through `MapsRepository` without changing the engine.

## Bootstrap and run

Flutter SDK is not available in the web build sandbox. On a Flutter development machine:

```sh
cd navpod_flutter
flutter create --platforms=android,ios .   # fills generated wrapper files; retain supplied manifests
flutter pub get
flutter analyze
flutter test
flutter run
```

Use the latest stable Flutter. Add a Mapbox **public** token in Settings. Search and routing will not pretend to work without it; the bundled MG Road simulation works without a token. Do not put Mapbox secret tokens in the app. Restrict the public token by bundle/application ID where supported and implement a backend token exchange if required by your provider plan.

Release commands after signing and generated-wrapper setup:

```sh
flutter build appbundle --release
flutter build ipa --release
```

## Background behavior

Android uses Geolocator's real foreground location service with a persistent notification, high-accuracy 100 ms stream, wake lock, background-location permission and Android 14 foreground-service declaration. iOS enables `location` and `bluetooth-central` background modes with Always/When In Use descriptions and visible background location indication.

No mobile platform guarantees execution after the user force-quits the app or the OS kills the process. Battery saver/OEM policies can further restrict execution. These are platform constraints, not silent fallbacks. Background BLE keeps its native connection while the process is alive; bonded LE Secure Connections should be required by ESP32 firmware for sensitive operations.

## Protocol

Protocol v2 retains the v1 sync/CRC framing and decodes v1 navigation packets. Navigation v2 carries direction, uint32 turn distance, heading, speed, uint32 remaining distance, arrival, device battery, phone battery and bounded UTF-8 street text. Ping, keepalive, status, phone battery, firmware and OTA packet IDs are reserved/available. Every physical write is serialized and acknowledged with 900 ms timeout and three attempts. OTA is an interface only; no update success is simulated.

## Release gates still requiring real infrastructure/hardware

This source is a native implementation foundation, not a claim that store binaries have been signed or road-certified. Before commercial release:

1. Run `flutter analyze` and tests on the selected stable Flutter SDK and resolve any SDK-generated wrapper differences.
2. Configure Mapbox production credentials, usage limits, attribution/privacy terms and provider SLA.
3. Validate GATT UUIDs, ACK semantics, pairing/encryption and protocol v2 on actual ESP32-C6 firmware.
4. Test locked-screen/multi-hour rides on representative Android OEMs and iPhones, including BLE headset routing and low-power behavior.
5. Add Play/App Store signing, icons, screenshots, privacy labels/data-safety forms and location/background-service declarations.
6. Profile 60 FPS, memory and battery on low-end target phones; tune GPS interval to ride speed where appropriate.
7. Keep OTA disabled until signed manifests, chunk integrity, rollback and recovery are implemented end to end.

Flutter Blue Plus is pinned to **1.36.8**, the final BSD-licensed line, rather than declaring an unpurchased commercial license on the 2.x line. Reassess licensing before upgrading it.
