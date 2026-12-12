import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';

import '../features/bluetooth/ble_repository.dart';
import 'models.dart';

class FirmwareManifest {
  const FirmwareManifest({required this.version, required this.url, required this.sha256, required this.size});
  final String version;
  final String url;
  final String sha256;
  final int size;
}

class OtaService {
  OtaService(this._ble, {http.Client? client}) : _client = client ?? http.Client();
  final BleRepository _ble;
  final http.Client _client;
  final _states = StreamController<OtaProgress>.broadcast();
  OtaProgress _progress = const OtaProgress();

  OtaProgress get progress => _progress;
  Stream<OtaProgress> get stream => _states.stream;

  void _emit(OtaProgress value) {
    _progress = value;
    _states.add(value);
  }

  Future<FirmwareManifest?> check(String manifestUrl, String currentVersion) async {
    _emit(OtaProgress(phase: OtaPhase.checking, currentVersion: currentVersion, message: 'Checking firmware…'));
    if (manifestUrl.trim().isEmpty) {
      _emit(OtaProgress(phase: OtaPhase.idle, currentVersion: currentVersion, message: 'Set a firmware manifest URL in Settings.'));
      return null;
    }
    final response = await _client.get(Uri.parse(manifestUrl)).timeout(const Duration(seconds: 20));
    if (response.statusCode != 200) throw HttpException('Manifest HTTP ${response.statusCode}');
    final json = (jsonDecode(response.body) as Map).cast<String, dynamic>();
    final manifest = FirmwareManifest(
      version: json['version'] as String,
      url: json['url'] as String,
      sha256: (json['sha256'] as String).toLowerCase(),
      size: (json['size'] as num).toInt(),
    );
    _emit(OtaProgress(
      phase: OtaPhase.idle,
      currentVersion: currentVersion,
      latestVersion: manifest.version,
      message: _newer(manifest.version, currentVersion) ? 'Update ${manifest.version} available' : 'Firmware is current',
    ));
    return manifest;
  }

  Future<void> update({required String manifestUrl, required String currentVersion}) async {
    try {
      final manifest = await check(manifestUrl, currentVersion);
      if (manifest == null) return;
      if (!_newer(manifest.version, currentVersion)) {
        _emit(_progress.copyWith(phase: OtaPhase.complete, message: 'Already on ${manifest.version}'));
        return;
      }
      _emit(_progress.copyWith(phase: OtaPhase.downloading, latestVersion: manifest.version, progress: 0, message: 'Downloading firmware…'));
      final file = await _download(manifest);
      _emit(_progress.copyWith(phase: OtaPhase.verifying, progress: 1, message: 'Verifying SHA-256…'));
      final digest = (await sha256.bind(file.openRead()).first).toString();
      if (digest != manifest.sha256) {
        await file.delete();
        throw StateError('Firmware checksum mismatch. Update aborted.');
      }
      final bytes = await file.readAsBytes();
      _emit(_progress.copyWith(phase: OtaPhase.transferring, progress: 0, message: 'Sending to NavPod…'));
      await _ble.transferFirmware(
        bytes: bytes,
        version: manifest.version,
        sha256: digest,
        onProgress: (p) => _emit(_progress.copyWith(progress: p, message: 'Transfer ${(p * 100).round()}%')),
      );
      _emit(_progress.copyWith(phase: OtaPhase.finishing, progress: 1, message: 'NavPod is applying the update…'));
      _emit(_progress.copyWith(phase: OtaPhase.complete, message: 'Update ${manifest.version} transferred.'));
    } catch (error) {
      _emit(_progress.copyWith(phase: OtaPhase.failed, error: '$error', message: 'Update failed'));
      rethrow;
    }
  }

  Future<File> _download(FirmwareManifest manifest) async {
    final dir = await getTemporaryDirectory();
    final file = File('${dir.path}/navpod-${manifest.version}.bin');
    final request = http.Request('GET', Uri.parse(manifest.url));
    final response = await _client.send(request).timeout(const Duration(minutes: 5));
    if (response.statusCode != 200) throw HttpException('Firmware HTTP ${response.statusCode}');
    final sink = file.openWrite();
    var received = 0;
    final total = manifest.size == 0 ? (response.contentLength ?? 1) : manifest.size;
    await for (final chunk in response.stream) {
      received += chunk.length;
      sink.add(chunk);
      _emit(_progress.copyWith(progress: (received / total).clamp(0, 1), message: 'Downloading ${(received / 1024).round()} KB'));
    }
    await sink.close();
    return file;
  }

  bool _newer(String latest, String current) {
    final a = latest.split('.').map((p) => int.tryParse(p.replaceAll(RegExp(r'[^0-9]'), '')) ?? 0).toList();
    final b = current.split('.').map((p) => int.tryParse(p.replaceAll(RegExp(r'[^0-9]'), '')) ?? 0).toList();
    for (var i = 0; i < 3; i++) {
      final lv = i < a.length ? a[i] : 0;
      final cv = i < b.length ? b[i] : 0;
      if (lv > cv) return true;
      if (lv < cv) return false;
    }
    return false;
  }

  Future<void> dispose() async => _states.close();
}
