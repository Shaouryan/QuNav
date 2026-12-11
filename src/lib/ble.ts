import type { DeviceState, Settings } from '../types';
import { acknowledgement, decodeFrame, encodeNavigation, frame, heartbeat, PacketType, toHex, type NavigationPacket } from './protocol';

export const BLE_UUIDS = {
  service: '7a4e0001-6f70-4d31-9a52-4e6176506f64',
  navigation: '7a4e0002-6f70-4d31-9a52-4e6176506f64',
  status: '7a4e0003-6f70-4d31-9a52-4e6176506f64',
  acknowledgement: '7a4e0004-6f70-4d31-9a52-4e6176506f64',
  configuration: '7a4e0005-6f70-4d31-9a52-4e6176506f64',
  ota: '7a4e0006-6f70-4d31-9a52-4e6176506f64',
} as const;

export type PacketLog = { id: number; direction: 'TX' | 'RX'; type: string; hex: string; acknowledged?: boolean; at: number };
type StateListener = (patch: Partial<DeviceState>) => void;
type PacketListener = (entry: PacketLog) => void;

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const text = (value: DataView) => new TextDecoder().decode(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)).replace(/\0/g, '');

/** Transport abstraction shared by the physical adapter and local bench device. */
export class BleManager {
  private device: any = null;
  private server: any = null;
  private navigationChar: any = null;
  private configChar: any = null;
  private sequence = 0;
  private pending = new Map<number, { resolve: () => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private demoTimers: ReturnType<typeof setInterval>[] = [];
  private manuallyDisconnected = false;
  private reconnectAttempts = 0;
  private demoBattery = 84;
  private demoCharging = false;
  private autoReconnect = true;

  constructor(private onState: StateListener, private onPacket: PacketListener) {}

  get isConnected() { return this.device?.gatt?.connected || this.demoTimers.length > 0; }

  setAutoReconnect(enabled: boolean) { this.autoReconnect = enabled; }

  async connectDemo() {
    this.cleanup(); this.manuallyDisconnected = false;
    this.onState({ mode: 'demo', connection: 'connecting', error: null, name: 'NavPod Bench', rssi: -48, battery: this.demoBattery, firmware: '1.4.2-bench', serial: 'BENCH-C6-0001', charging: this.demoCharging });
    await wait(650);
    this.onState({ connection: 'connected', rssi: -48, lastAck: null });
    const telemetry = setInterval(() => {
      const rssi = -47 - Math.round(Math.random() * 13);
      this.onState({ rssi });
    }, 2400);
    const heartbeatTimer = setInterval(() => {
      const packet = heartbeat(this.sequence++);
      this.log('RX', 'Heartbeat', packet, true);
      this.onState({ lastAck: this.sequence - 1 });
    }, 15000);
    this.demoTimers = [telemetry, heartbeatTimer];
  }

  async connectWebBluetooth() {
    const bluetooth = (navigator as any).bluetooth;
    if (!bluetooth) throw new Error('Web Bluetooth is unavailable. Use Chrome/Edge on Android or desktop, or connect the bench device.');
    this.cleanup(); this.manuallyDisconnected = false;
    this.onState({ mode: 'web-bluetooth', connection: 'scanning', error: null, rssi: null });
    try {
      this.device = await bluetooth.requestDevice({
        filters: [{ services: [BLE_UUIDS.service] }, { namePrefix: 'NavPod' }, { namePrefix: 'NAVPOD' }],
        optionalServices: [BLE_UUIDS.service, 'battery_service', 'device_information'],
      });
      if (!this.device) throw new Error('No device selected');
      this.device.addEventListener('gattserverdisconnected', this.handleDisconnect);
      this.onState({ connection: 'connecting', name: this.device.name || 'NavPod' });
      await this.connectSelectedDevice();
    } catch (error: any) {
      this.manuallyDisconnected = true;
      if (this.device?.gatt?.connected) this.device.gatt.disconnect();
      this.cleanup();
      this.onState({ connection: 'disconnected', error: error?.message || 'Bluetooth connection failed', rssi: null });
      throw error;
    }
  }

  private async connectSelectedDevice() {
    this.server = await this.device.gatt.connect();
    const service = await this.server.getPrimaryService(BLE_UUIDS.service);
    this.navigationChar = await service.getCharacteristic(BLE_UUIDS.navigation);
    this.configChar = await service.getCharacteristic(BLE_UUIDS.configuration);
    const ackChar = await service.getCharacteristic(BLE_UUIDS.acknowledgement);
    await ackChar.startNotifications();
    ackChar.addEventListener('characteristicvaluechanged', (event: any) => this.handleNotification(event.target.value));
    try {
      const statusChar = await service.getCharacteristic(BLE_UUIDS.status);
      await statusChar.startNotifications();
      statusChar.addEventListener('characteristicvaluechanged', (event: any) => this.handleNotification(event.target.value));
    } catch { /* Status notifications are optional in protocol v1. */ }
    let battery = 0, firmware = 'Unknown', serial = 'Not exposed';
    try {
      const batteryService = await this.server.getPrimaryService('battery_service');
      const characteristic = await batteryService.getCharacteristic('battery_level');
      battery = (await characteristic.readValue()).getUint8(0);
      await characteristic.startNotifications();
      characteristic.addEventListener('characteristicvaluechanged', (event: any) => this.onState({ battery: event.target.value.getUint8(0) }));
    } catch { /* Custom battery packets remain available. */ }
    try {
      const info = await this.server.getPrimaryService('device_information');
      try { firmware = text(await (await info.getCharacteristic('firmware_revision_string')).readValue()); } catch { /* optional */ }
      try { serial = text(await (await info.getCharacteristic('serial_number_string')).readValue()); } catch { /* optional */ }
    } catch { /* Device Information Service is optional. */ }
    this.reconnectAttempts = 0;
    this.onState({ connection: 'connected', name: this.device.name || 'NavPod', battery, firmware, serial, rssi: null, error: null });
  }

  private handleDisconnect = () => {
    this.onState({ connection: 'disconnected', rssi: null });
    if (!this.manuallyDisconnected && this.autoReconnect && this.device && this.reconnectAttempts < 5) {
      const attempt = ++this.reconnectAttempts;
      this.onState({ connection: 'reconnecting', error: `Link lost · reconnect attempt ${attempt}/5` });
      setTimeout(async () => {
        try { await this.connectSelectedDevice(); }
        catch (error: any) {
          if (attempt >= 5) this.onState({ connection: 'disconnected', error: 'Could not reconnect. Return to Home and reconnect manually.' });
          else this.handleDisconnect();
        }
      }, Math.min(8000, 900 * 2 ** attempt));
    }
  };

  private handleNotification(value: DataView) {
    const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    try {
      const packet = decodeFrame(bytes);
      this.log('RX', PacketType[packet.type] || 'Unknown', bytes);
      if (packet.type === PacketType.Acknowledgement) {
        const pending = this.pending.get(packet.sequence);
        if (pending) { clearTimeout(pending.timer); pending.resolve(); this.pending.delete(packet.sequence); }
        this.onState({ lastAck: packet.sequence });
      } else if (packet.type === PacketType.Battery && packet.payload.length) {
        this.onState({ battery: packet.payload[0] });
      } else if (packet.type === PacketType.Status && packet.payload.length) {
        this.onState({ charging: (packet.payload[0] & 0x01) === 0x01 });
      }
    } catch (error: any) { this.onState({ error: error.message }); }
  }

  async sendNavigation(packet: NavigationPacket): Promise<boolean> {
    const seq = this.sequence++ & 0xff;
    const bytes = encodeNavigation(packet, seq);
    return this.send(bytes, seq, 'Navigation');
  }

  async sendDisplaySettings(settings: Settings) {
    const payload = new Uint8Array([0x02, settings.brightness, settings.displayTimeout, settings.vibration]);
    return this.send(frame(PacketType.Configuration, this.sequence & 0xff, payload), this.sequence++ & 0xff, 'Configuration');
  }

  async renameDevice(name: string) {
    const encoded = new TextEncoder().encode(name.slice(0, 24));
    const payload = new Uint8Array(2 + encoded.length); payload[0] = 0x01; payload[1] = encoded.length; payload.set(encoded, 2);
    const seq = this.sequence++ & 0xff;
    await this.send(frame(PacketType.Configuration, seq, payload), seq, 'Configuration');
    this.onState({ name });
  }

  async factoryReset() {
    const seq = this.sequence++ & 0xff;
    await this.send(frame(PacketType.Configuration, seq, new Uint8Array([0xff, 0x4e, 0x50])), seq, 'Factory reset');
  }

  setDemoBattery(value: number) {
    this.demoBattery = Math.max(0, Math.min(100, value));
    this.onState({ battery: this.demoBattery });
    const packet = frame(PacketType.Battery, this.sequence++ & 0xff, new Uint8Array([this.demoBattery]));
    this.log('RX', 'Battery', packet, true);
  }

  setDemoCharging(charging: boolean) {
    this.demoCharging = charging;
    this.onState({ charging });
    const packet = frame(PacketType.Status, this.sequence++ & 0xff, new Uint8Array([charging ? 1 : 0]));
    this.log('RX', 'Status', packet, true);
  }

  private async send(bytes: Uint8Array, sequence: number, label: string): Promise<boolean> {
    if (this.demoTimers.length) {
      this.log('TX', label, bytes);
      await wait(45 + Math.random() * 40);
      const ack = acknowledgement(sequence);
      this.log('RX', 'Acknowledgement', ack, true);
      this.onState({ lastAck: sequence });
      return true;
    }
    if (!this.navigationChar || !this.device?.gatt?.connected) return false;
    this.log('TX', label, bytes);
    const acknowledged = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(sequence); reject(new Error(`ACK timeout for packet ${sequence}`)); }, 1800);
      this.pending.set(sequence, { resolve, reject, timer });
    });
    try {
      const characteristic = label === 'Configuration' || label === 'Factory reset' ? (this.configChar || this.navigationChar) : this.navigationChar;
      if (characteristic.writeValueWithResponse) await characteristic.writeValueWithResponse(bytes);
      else await characteristic.writeValue(bytes);
      await acknowledged;
      return true;
    } catch (error) {
      const pending = this.pending.get(sequence); if (pending) { clearTimeout(pending.timer); this.pending.delete(sequence); }
      throw error;
    }
  }

  private log(direction: 'TX' | 'RX', type: string, bytes: Uint8Array, acknowledged?: boolean) {
    this.onPacket({ id: Date.now() + Math.random(), direction, type, hex: toHex(bytes), acknowledged, at: Date.now() });
  }

  async disconnect() {
    this.manuallyDisconnected = true;
    if (this.device?.gatt?.connected) this.device.gatt.disconnect();
    this.cleanup();
    this.onState({ connection: 'disconnected', rssi: null, error: null });
  }

  private cleanup() {
    this.demoTimers.forEach(clearInterval); this.demoTimers = [];
    this.pending.forEach(p => clearTimeout(p.timer)); this.pending.clear();
    this.navigationChar = null; this.configChar = null; this.server = null;
  }
}

/** Reserved OTA transport boundary. No update is claimed or performed in v1. */
export const OTA_ARCHITECTURE = {
  characteristic: BLE_UUIDS.ota,
  phases: ['Manifest validation', 'Signature verification', 'Chunk transfer + ACK', 'ESP32-C6 slot swap', 'Rollback on boot failure'],
  implemented: false,
};
