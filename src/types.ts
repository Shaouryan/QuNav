export type Direction =
  | 'straight' | 'left' | 'right' | 'slight-left' | 'slight-right'
  | 'sharp-left' | 'sharp-right' | 'uturn' | 'merge' | 'roundabout'
  | 'arrive' | 'depart';

export type Coordinate = { lat: number; lng: number };

export type Place = {
  id: string;
  name: string;
  address: string;
  coordinate: Coordinate;
  kind?: 'home' | 'work' | 'favorite' | 'recent' | 'search';
};

export type RouteStep = {
  id: string;
  instruction: string;
  street: string;
  direction: Direction;
  distance: number;
  duration: number;
  coordinate: Coordinate;
  atDistance: number;
  speedLimit?: number;
  lanes?: { directions: string[]; active: boolean }[];
};

export type Route = {
  id: string;
  name: string;
  origin: Place;
  destination: Place;
  coordinates: Coordinate[];
  distance: number;
  duration: number;
  steps: RouteStep[];
  createdAt: number;
  provider: 'Valhalla' | 'OSRM' | 'Mapbox' | 'Offline cache';
  summary: string;
};

export type Ride = {
  id: string;
  name: string;
  startedAt: number;
  endedAt: number;
  distance: number;
  duration: number;
  averageSpeed: number;
  maximumSpeed: number;
  destination: string;
  coordinates: Coordinate[];
  batteryStart: number;
  batteryEnd: number;
  mode: 'GPS' | 'Preview';
};

export type Settings = {
  units: 'metric' | 'imperial';
  brightness: number;
  sound: boolean;
  voice: boolean;
  volume: number;
  speechRate: 'normal' | 'fast' | 'very-fast';
  displayTimeout: number;
  vibration: number;
  avoidHighways: boolean;
  avoidTolls: boolean;
  routePreference: 'fastest' | 'shortest';
  autoReconnect: boolean;
  mapboxToken: string;
};

export type ConnectionState = 'disconnected' | 'scanning' | 'connecting' | 'connected' | 'reconnecting';

export type DeviceState = {
  connection: ConnectionState;
  mode: 'none' | 'demo' | 'web-bluetooth';
  name: string;
  battery: number;
  charging: boolean;
  rssi: number | null;
  firmware: string;
  serial: string;
  lastAck: number | null;
  packetsSent: number;
  error: string | null;
};

export type LiveStats = {
  speed: number;
  averageSpeed: number;
  maximumSpeed: number;
  distance: number;
  elapsed: number;
  heading: number | null;
  altitude: number | null;
  accuracy: number | null;
};

export type NavState = {
  stepIndex: number;
  distanceToNext: number;
  progress: number;
  direction: Direction;
  street: string;
  eta: number;
  offRoute: boolean;
  arrived: boolean;
  recalculating: boolean;
};

export type AppTab = 'home' | 'search' | 'rides' | 'device' | 'settings' | 'ride';

export type ToastMessage = { id: number; title: string; detail?: string; tone?: 'default' | 'warning' | 'success' };

export type Weather = {
  temperature: number;
  weatherCode: number;
  windSpeed: number;
  sunrise: string;
  sunset: string;
};
