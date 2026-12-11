import type { Direction } from '../types';

/** NavPod wire protocol v1. All multi-byte integers are little-endian. */
export const PROTOCOL_VERSION = 1;
export const SYNC_A = 0x4e;
export const SYNC_B = 0x50;

export enum PacketType {
  Navigation = 0x01,
  Battery = 0x02,
  Status = 0x03,
  Heartbeat = 0x04,
  Acknowledgement = 0x05,
  FirmwareChunk = 0x06,
  Sensor = 0x07,
  Configuration = 0x08,
}

export enum DirectionCode {
  Straight, Left, Right, SlightLeft, SlightRight, SharpLeft, SharpRight,
  UTurn, Merge, Roundabout, Arrive, Depart,
}

export type NavigationPacket = {
  direction: Direction;
  distance: number;
  street: string;
  eta: number;
  speedLimit: number;
  battery: number;
};

const DIRECTIONS: Direction[] = ['straight', 'left', 'right', 'slight-left', 'slight-right', 'sharp-left', 'sharp-right', 'uturn', 'merge', 'roundabout', 'arrive', 'depart'];

export function crc16(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
  }
  return crc & 0xffff;
}

export function encodeNavigation(packet: NavigationPacket, sequence: number): Uint8Array {
  const encoder = new TextEncoder();
  let streetText = '';
  for (const character of packet.street) {
    if (encoder.encode(streetText + character).length > 31) break;
    streetText += character;
  }
  const street = encoder.encode(streetText);
  // direction u8, distance u16, ETA minutes-from-midnight u16, limit u8,
  // battery u8, street length u8, street UTF-8 (max 31 bytes).
  const payload = new Uint8Array(8 + street.length);
  const view = new DataView(payload.buffer);
  payload[0] = Math.max(0, DIRECTIONS.indexOf(packet.direction));
  view.setUint16(1, Math.min(65535, Math.max(0, Math.round(packet.distance))), true);
  const date = new Date(packet.eta);
  view.setUint16(3, date.getHours() * 60 + date.getMinutes(), true);
  payload[5] = Math.min(255, packet.speedLimit || 0);
  payload[6] = Math.min(100, Math.max(0, packet.battery));
  payload[7] = street.length;
  payload.set(street, 8);
  return frame(PacketType.Navigation, sequence, payload);
}

export function frame(type: PacketType, sequence: number, payload: Uint8Array = new Uint8Array(), flags = 0): Uint8Array {
  const result = new Uint8Array(10 + payload.length);
  const view = new DataView(result.buffer);
  result[0] = SYNC_A; result[1] = SYNC_B; result[2] = PROTOCOL_VERSION;
  result[3] = type; result[4] = flags; result[5] = sequence & 0xff;
  view.setUint16(6, payload.length, true); result.set(payload, 8);
  view.setUint16(8 + payload.length, crc16(result.subarray(2, 8 + payload.length)), true);
  return result;
}

export function decodeFrame(bytes: Uint8Array) {
  if (bytes.length < 10 || bytes[0] !== SYNC_A || bytes[1] !== SYNC_B) throw new Error('Invalid NavPod frame');
  if (bytes[2] !== PROTOCOL_VERSION) throw new Error(`Unsupported protocol v${bytes[2]}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint16(6, true);
  if (bytes.length !== length + 10) throw new Error('Truncated NavPod payload');
  if (view.getUint16(8 + length, true) !== crc16(bytes.subarray(2, 8 + length))) throw new Error('Packet CRC mismatch');
  return { version: bytes[2], type: bytes[3] as PacketType, flags: bytes[4], sequence: bytes[5], payload: bytes.slice(8, 8 + length) };
}

export function decodeNavigation(bytes: Uint8Array): NavigationPacket & { sequence: number } {
  const decoded = decodeFrame(bytes);
  if (decoded.type !== PacketType.Navigation) throw new Error('Not a navigation packet');
  const p = decoded.payload;
  if (p.length < 8 || p.length < 8 + p[7]) throw new Error('Malformed navigation payload');
  const view = new DataView(p.buffer, p.byteOffset, p.byteLength);
  const now = new Date(); now.setHours(Math.floor(view.getUint16(3, true) / 60), view.getUint16(3, true) % 60, 0, 0);
  return {
    direction: DIRECTIONS[p[0]] || 'straight', distance: view.getUint16(1, true), eta: now.getTime(),
    speedLimit: p[5], battery: p[6], street: new TextDecoder().decode(p.slice(8, 8 + p[7])), sequence: decoded.sequence,
  };
}

export function acknowledgement(sequence: number, accepted = true): Uint8Array {
  return frame(PacketType.Acknowledgement, sequence, new Uint8Array([accepted ? 1 : 0]));
}

export function heartbeat(sequence: number): Uint8Array {
  return frame(PacketType.Heartbeat, sequence, new Uint8Array([Math.round(Date.now() / 1000) & 0xff]));
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(' ').toUpperCase();
}
