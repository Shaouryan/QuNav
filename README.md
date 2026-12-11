# NavPod

This repository now contains two deliberately separate implementations:

- **React web reference** (`src/`): the existing interactive prototype, styling and browser-based routing/BLE bench. Run with `npm run build`.
- **Native Flutter application** (`navpod_flutter/`): Android/iOS implementation with Riverpod, native BLE, India-only Mapbox geocoding/directions, Geolocator background navigation, secure storage, TTS, simulation, protocol v2 and the 128×160 CustomPainter display.

See [`navpod_flutter/README.md`](navpod_flutter/README.md) for bootstrap, architecture, background limitations and commercial release gates, and [`navpod_flutter/docs/PROTOCOL.md`](navpod_flutter/docs/PROTOCOL.md) for the ESP32-C6 wire contract.
