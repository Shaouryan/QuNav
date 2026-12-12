import 'dart:async';
import 'dart:io';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui';

import 'package:flutter/foundation.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';

import 'models.dart';
import 'storage.dart';

const indiaRegions = <MapRegion>[
  MapRegion(id: 'india-overview', name: 'India overview', west: 68, south: 6.5, east: 97.4, north: 35.5, minZoom: 5, maxZoom: 8),
  MapRegion(id: 'bengaluru', name: 'Bengaluru', west: 77.35, south: 12.75, east: 77.85, north: 13.25, minZoom: 10, maxZoom: 14),
  MapRegion(id: 'mumbai', name: 'Mumbai', west: 72.75, south: 18.85, east: 73.15, north: 19.35, minZoom: 10, maxZoom: 14),
  MapRegion(id: 'delhi', name: 'Delhi NCR', west: 76.85, south: 28.35, east: 77.55, north: 28.95, minZoom: 10, maxZoom: 14),
  MapRegion(id: 'pune', name: 'Pune', west: 73.65, south: 18.4, east: 74.05, north: 18.75, minZoom: 10, maxZoom: 14),
  MapRegion(id: 'hyderabad', name: 'Hyderabad', west: 78.25, south: 17.2, east: 78.65, north: 17.55, minZoom: 10, maxZoom: 14),
  MapRegion(id: 'chennai', name: 'Chennai', west: 80.05, south: 12.85, east: 80.35, north: 13.25, minZoom: 10, maxZoom: 14),
];

class OfflineMapService {
  OfflineMapService(this._store, {http.Client? client}) : _client = client ?? http.Client();
  final LocalStore _store;
  final http.Client _client;
  final _progress = StreamController<OfflinePackStatus>.broadcast();
  bool _cancel = false;

  Stream<OfflinePackStatus> get progress => _progress.stream;

  Future<Directory> _root() async {
    final docs = await getApplicationSupportDirectory();
    final dir = Directory('${docs.path}/tiles');
    if (!await dir.exists()) await dir.create(recursive: true);
    return dir;
  }

  File tileFile(Directory root, int z, int x, int y) => File('${root.path}/$z/$x/$y.png');

  int estimatedTiles(MapRegion region) {
    var total = 0;
    for (var z = region.minZoom; z <= region.maxZoom; z++) {
      final minX = _lon2tile(region.west, z);
      final maxX = _lon2tile(region.east, z);
      final minY = _lat2tile(region.north, z);
      final maxY = _lat2tile(region.south, z);
      total += (maxX - minX + 1) * (maxY - minY + 1);
    }
    return total;
  }

  Future<OfflinePackStatus> status(MapRegion region) async {
    final meta = _store.readJson('offline_${region.id}');
    final total = estimatedTiles(region);
    return OfflinePackStatus(
      region: region,
      downloadedTiles: (meta['tiles'] as num?)?.toInt() ?? 0,
      totalTiles: total,
      bytes: (meta['bytes'] as num?)?.toInt() ?? 0,
      ready: meta['ready'] == true,
    );
  }

  Future<List<OfflinePackStatus>> allStatuses() async {
    final result = <OfflinePackStatus>[];
    for (final region in indiaRegions) {
      result.add(await status(region));
    }
    return result;
  }

  Future<int> storageBytes() async {
    final root = await _root();
    var total = 0;
    await for (final entity in root.list(recursive: true)) {
      if (entity is File) total += await entity.length();
    }
    return total;
  }

  Future<void> cancel() async => _cancel = true;

  Future<void> delete(MapRegion region) async {
    final root = await _root();
    for (var z = region.minZoom; z <= region.maxZoom; z++) {
      final dir = Directory('${root.path}/$z');
      if (await dir.exists()) {
        // Keep shared overview tiles; only wipe city packs at z>=10 by bounding box.
        if (z >= 10) {
          final minX = _lon2tile(region.west, z);
          final maxX = _lon2tile(region.east, z);
          for (var x = minX; x <= maxX; x++) {
            final xdir = Directory('${dir.path}/$x');
            if (await xdir.exists()) await xdir.delete(recursive: true);
          }
        }
      }
    }
    await _store.delete('offline_${region.id}');
  }

  Future<void> download(MapRegion region) async {
    _cancel = false;
    final root = await _root();
    final total = estimatedTiles(region);
    var downloaded = 0;
    var bytes = 0;
    for (var z = region.minZoom; z <= region.maxZoom; z++) {
      final minX = _lon2tile(region.west, z);
      final maxX = _lon2tile(region.east, z);
      final minY = _lat2tile(region.north, z);
      final maxY = _lat2tile(region.south, z);
      for (var x = minX; x <= maxX; x++) {
        for (var y = minY; y <= maxY; y++) {
          if (_cancel) throw StateError('Download cancelled');
          final file = tileFile(root, z, x, y);
          if (!await file.exists()) {
            final uri = Uri.parse('https://basemaps.cartocdn.com/dark_all/$z/$x/$y.png');
            final response = await _client.get(uri, headers: {'User-Agent': 'NavPod/1.1 (motorcycle navigation; tiles for offline riding)'}).timeout(const Duration(seconds: 20));
            if (response.statusCode != 200) {
              throw HttpException('Tile $z/$x/$y failed (${response.statusCode})');
            }
            await file.parent.create(recursive: true);
            await file.writeAsBytes(response.bodyBytes, flush: true);
            bytes += response.bodyBytes.length;
          } else {
            bytes += await file.length();
          }
          downloaded++;
          if (downloaded % 8 == 0 || downloaded == total) {
            final status = OfflinePackStatus(region: region, downloadedTiles: downloaded, totalTiles: total, bytes: bytes, ready: false);
            _progress.add(status);
            await _store.saveJson('offline_${region.id}', {'tiles': downloaded, 'bytes': bytes, 'ready': false});
          }
        }
      }
    }
    await _store.saveJson('offline_${region.id}', {'tiles': downloaded, 'bytes': bytes, 'ready': true});
    _progress.add(OfflinePackStatus(region: region, downloadedTiles: downloaded, totalTiles: total, bytes: bytes, ready: true));
  }

  int _lon2tile(double lon, int z) => ((lon + 180.0) / 360.0 * (1 << z)).floor().clamp(0, (1 << z) - 1);
  int _lat2tile(double lat, int z) {
    final rad = lat * math.pi / 180;
    return ((1 - math.log(math.tan(rad) + 1 / math.cos(rad)) / math.pi) / 2 * (1 << z)).floor().clamp(0, (1 << z) - 1);
  }
}

class CachedTileProvider extends TileProvider {
  CachedTileProvider(this._service);
  final OfflineMapService _service;
  final _memory = <String, ImageProvider>{};

  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) {
    final key = '${coordinates.z}/${coordinates.x}/${coordinates.y}';
    return _memory.putIfAbsent(key, () => _DiskOrNetworkImage(_service, coordinates, options.tileProvider == this ? options.urlTemplate ?? '' : options.urlTemplate ?? ''));
  }
}

class _DiskOrNetworkImage extends ImageProvider<_DiskOrNetworkImage> {
  const _DiskOrNetworkImage(this.service, this.coordinates, this.template);
  final OfflineMapService service;
  final TileCoordinates coordinates;
  final String template;

  @override
  Future<_DiskOrNetworkImage> obtainKey(ImageConfiguration configuration) => SynchronousFuture(this);

  @override
  ImageStreamCompleter loadImage(_DiskOrNetworkImage key, ImageDecoderCallback decode) {
    return MultiFrameImageStreamCompleter(
      codec: _load(decode),
      scale: 1,
    );
  }

  Future<Codec> _load(ImageDecoderCallback decode) async {
    final root = await service._root();
    final file = service.tileFile(root, coordinates.z, coordinates.x, coordinates.y);
    Uint8List bytes;
    if (await file.exists()) {
      bytes = await file.readAsBytes();
    } else {
      final url = (template.isEmpty ? 'https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png' : template)
          .replaceAll('{z}', '${coordinates.z}')
          .replaceAll('{x}', '${coordinates.x}')
          .replaceAll('{y}', '${coordinates.y}')
          .replaceAll('{s}', 'a');
      final response = await http.get(Uri.parse(url), headers: {'User-Agent': 'NavPod/1.1'}).timeout(const Duration(seconds: 15));
      if (response.statusCode != 200) throw HttpException('Tile fetch failed');
      bytes = response.bodyBytes;
      await file.parent.create(recursive: true);
      await file.writeAsBytes(bytes);
    }
    final buffer = await ImmutableBuffer.fromUint8List(bytes);
    return decode(buffer);
  }

  @override
  bool operator ==(Object other) => other is _DiskOrNetworkImage && other.coordinates == coordinates;
  @override
  int get hashCode => coordinates.hashCode;
}
