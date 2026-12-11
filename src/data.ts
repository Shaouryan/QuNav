import type { DeviceState, Place, Ride, Route, Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  units: 'metric', brightness: 78, sound: true, voice: false, volume: 70, speechRate: 'normal',
  displayTimeout: 30, vibration: 55, avoidHighways: false, avoidTolls: true,
  routePreference: 'fastest', autoReconnect: true, mapboxToken: '',
};

export const INITIAL_DEVICE: DeviceState = {
  connection: 'disconnected', mode: 'none', name: 'NavPod One', battery: 84,
  rssi: null, charging: false, firmware: '1.4.2', serial: 'NP-C6-8F21-0042', lastAck: null,
  packetsSent: 0, error: null,
};

export const ORIGIN: Place = {
  id: 'origin-indiranagar', name: 'Indiranagar', address: '100 Feet Road, Bengaluru',
  coordinate: { lat: 12.9719, lng: 77.6412 }, kind: 'recent',
};

export const SAVED_PLACES: Place[] = [
  { id: 'home', name: 'Home', address: 'Indiranagar, Bengaluru', coordinate: { lat: 12.9719, lng: 77.6412 }, kind: 'home' },
  { id: 'work', name: 'Work', address: 'Manyata Tech Park, Bengaluru', coordinate: { lat: 13.0425, lng: 77.6200 }, kind: 'work' },
  { id: 'fav-cubbon', name: 'Cubbon Park', address: 'Kasturba Road, Bengaluru', coordinate: { lat: 12.9763, lng: 77.5929 }, kind: 'favorite' },
  { id: 'fav-nandi', name: 'Nandi Hills', address: 'Chikkaballapur, Karnataka', coordinate: { lat: 13.3702, lng: 77.6835 }, kind: 'favorite' },
];

export const POPULAR_PLACES: Place[] = [
  { id: 'popular-pune', name: 'Pune', address: 'Maharashtra, India', coordinate: { lat: 18.5204, lng: 73.8567 } },
  { id: 'popular-mumbai', name: 'Mumbai', address: 'Maharashtra, India', coordinate: { lat: 19.0760, lng: 72.8777 } },
  { id: 'popular-delhi', name: 'Delhi', address: 'Delhi, India', coordinate: { lat: 28.6139, lng: 77.2090 } },
  { id: 'popular-bengaluru', name: 'Bengaluru', address: 'Karnataka, India', coordinate: { lat: 12.9716, lng: 77.5946 } },
  { id: 'popular-hyderabad', name: 'Hyderabad', address: 'Telangana, India', coordinate: { lat: 17.3850, lng: 78.4867 } },
  { id: 'popular-goa', name: 'Goa', address: 'Goa, India', coordinate: { lat: 15.2993, lng: 74.1240 } },
];

export const QUICK_PLACES: Place[] = [
  { id: 'q-mg-road', name: 'MG Road', address: 'Ashok Nagar, Bengaluru', coordinate: { lat: 12.9756, lng: 77.6068 } },
  { id: 'q-cubbon', name: 'Cubbon Park', address: 'Kasturba Road, Bengaluru', coordinate: { lat: 12.9763, lng: 77.5929 } },
  { id: 'q-nandi', name: 'Nandi Hills', address: 'Chikkaballapur, Karnataka', coordinate: { lat: 13.3702, lng: 77.6835 } },
  { id: 'q-kora', name: 'Koramangala', address: '5th Block, Bengaluru', coordinate: { lat: 12.9352, lng: 77.6245 } },
  { id: 'q-airport', name: 'Kempegowda International Airport', address: 'Devanahalli, Bengaluru', coordinate: { lat: 13.1986, lng: 77.7066 } },
  { id: 'q-whitefield', name: 'Whitefield', address: 'Hope Farm, Bengaluru', coordinate: { lat: 12.9698, lng: 77.7500 } },
];

// A hand-authored, fully usable offline route. It is always identified as cached,
// never presented as a response from a live routing provider.
export const OFFLINE_ROUTE: Route = {
  id: 'offline-mg-road', name: 'Indiranagar → MG Road', origin: ORIGIN,
  destination: QUICK_PLACES[0], provider: 'Offline cache', createdAt: 0,
  summary: '100 Feet Rd · Old Madras Rd · MG Road', distance: 4380, duration: 744,
  coordinates: [
    { lat: 12.9719, lng: 77.6412 }, { lat: 12.9708, lng: 77.6385 },
    { lat: 12.9695, lng: 77.6350 }, { lat: 12.9688, lng: 77.6312 },
    { lat: 12.9691, lng: 77.6270 }, { lat: 12.9702, lng: 77.6235 },
    { lat: 12.9700, lng: 77.6192 }, { lat: 12.9685, lng: 77.6154 },
    { lat: 12.9681, lng: 77.6110 }, { lat: 12.9700, lng: 77.6082 },
    { lat: 12.9726, lng: 77.6070 }, { lat: 12.9756, lng: 77.6068 },
  ],
  steps: [
    { id: 's0', instruction: 'Head west on 100 Feet Road', street: '100 Feet Road', direction: 'depart', distance: 340, duration: 48, coordinate: { lat: 12.9719, lng: 77.6412 }, atDistance: 0 },
    { id: 's1', instruction: 'Turn left toward Old Madras Road', street: 'Old Madras Road', direction: 'left', distance: 910, duration: 142, coordinate: { lat: 12.9695, lng: 77.6350 }, atDistance: 690, speedLimit: 50 },
    { id: 's2', instruction: 'Continue straight past Ulsoor', street: 'Old Madras Road', direction: 'straight', distance: 1240, duration: 190, coordinate: { lat: 12.9691, lng: 77.6270 }, atDistance: 1600, speedLimit: 50 },
    { id: 's3', instruction: 'Keep right onto Swami Vivekananda Road', street: 'Swami Vivekananda Road', direction: 'slight-right', distance: 680, duration: 110, coordinate: { lat: 12.9685, lng: 77.6154 }, atDistance: 2840, speedLimit: 40 },
    { id: 's4', instruction: 'Turn right onto MG Road', street: 'MG Road', direction: 'right', distance: 420, duration: 84, coordinate: { lat: 12.9700, lng: 77.6082 }, atDistance: 3520, speedLimit: 40 },
    { id: 's5', instruction: 'Arrive at MG Road', street: 'MG Road', direction: 'arrive', distance: 0, duration: 0, coordinate: { lat: 12.9756, lng: 77.6068 }, atDistance: 4380 },
  ],
};

export const SEED_RIDES: Ride[] = [
  { id: 'ride-nandi-dawn', name: 'Nandi at first light', startedAt: Date.now() - 86400000 * 3, endedAt: Date.now() - 86400000 * 3 + 4860000, distance: 62400, duration: 4860, averageSpeed: 46.2, maximumSpeed: 87, destination: 'Nandi Hills', batteryStart: 96, batteryEnd: 78, mode: 'GPS', coordinates: [{ lat: 12.9719, lng: 77.6412 }, { lat: 13.0425, lng: 77.62 }, { lat: 13.240, lng: 77.71 }, { lat: 13.3702, lng: 77.6835 }] },
  { id: 'ride-cubbon-commute', name: 'Cubbon evening loop', startedAt: Date.now() - 86400000 * 6, endedAt: Date.now() - 86400000 * 6 + 1740000, distance: 14820, duration: 1740, averageSpeed: 30.7, maximumSpeed: 61, destination: 'Cubbon Park', batteryStart: 84, batteryEnd: 80, mode: 'GPS', coordinates: [{ lat: 12.9719, lng: 77.6412 }, { lat: 12.9756, lng: 77.6068 }, { lat: 12.9763, lng: 77.5929 }] },
  { id: 'ride-airport-run', name: 'Airport express', startedAt: Date.now() - 86400000 * 12, endedAt: Date.now() - 86400000 * 12 + 3060000, distance: 38900, duration: 3060, averageSpeed: 45.8, maximumSpeed: 91, destination: 'Kempegowda International Airport', batteryStart: 71, batteryEnd: 58, mode: 'GPS', coordinates: [{ lat: 12.9719, lng: 77.6412 }, { lat: 13.057, lng: 77.64 }, { lat: 13.1986, lng: 77.7066 }] },
  { id: 'ride-kora-coffee', name: 'Southside coffee run', startedAt: Date.now() - 86400000 * 17, endedAt: Date.now() - 86400000 * 17 + 1380000, distance: 9340, duration: 1380, averageSpeed: 24.4, maximumSpeed: 52, destination: 'Koramangala', batteryStart: 63, batteryEnd: 59, mode: 'GPS', coordinates: [{ lat: 12.9719, lng: 77.6412 }, { lat: 12.952, lng: 77.636 }, { lat: 12.9352, lng: 77.6245 }] },
];
