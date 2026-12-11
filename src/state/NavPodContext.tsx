import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BleManager, type PacketLog } from '../lib/ble';
import { bearingBetween, distanceBetween, formatDistance, nearestRoutePosition, planRoute, positionAlongRoute } from '../lib/navigation';
import { loadArray, loadStored, store } from '../lib/storage';
import { DEFAULT_SETTINGS, INITIAL_DEVICE, OFFLINE_ROUTE, ORIGIN, QUICK_PLACES, SAVED_PLACES, SEED_RIDES } from '../data';
import type { AppTab, Coordinate, DeviceState, LiveStats, NavState, Place, Ride, Route, Settings, ToastMessage } from '../types';

const EMPTY_STATS: LiveStats = { speed: 0, averageSpeed: 0, maximumSpeed: 0, distance: 0, elapsed: 0, heading: null, altitude: null, accuracy: null };
const EMPTY_NAV: NavState = { stepIndex: 1, distanceToNext: 0, progress: 0, direction: 'straight', street: '', eta: Date.now(), offRoute: false, arrived: false, recalculating: false };
const PREVIEW_RATE = 6;

type Runtime = {
  progress: number; speed: number; elapsed: number; maximumSpeed: number; distance: number;
  heading: number | null; altitude: number | null; accuracy: number | null;
  lastGps: Coordinate | null; lastGpsAt: number; offRouteCount: number; rerouting: boolean;
  startedAt: number; batteryStart: number; finalized: boolean;
};

type NavPodContextValue = {
  tab: AppTab; setTab: (tab: AppTab) => void;
  settings: Settings; updateSettings: (patch: Partial<Settings>) => void;
  device: DeviceState; connectDemo: () => Promise<void>; connectPhysical: () => Promise<void>; disconnectDevice: () => Promise<void>;
  renameDevice: (name: string) => Promise<void>; factoryReset: () => Promise<void>; setDemoBattery: (value: number) => void; setDemoCharging: (charging: boolean) => void;
  origin: Place; locateOrigin: () => Promise<Place>; favorites: Place[]; recentPlaces: Place[];
  toggleFavorite: (place: Place) => void; plan: (destination: Place) => Promise<Route | null>; planning: boolean; routeError: string | null;
  route: Route | null; setRoute: (route: Route | null) => void; useOfflineRoute: () => void;
  rides: Ride[]; deleteRide: (id: string) => void; clearRides: () => void;
  rideActive: boolean; rideMode: 'GPS' | 'Preview'; startRide: (route: Route, mode: 'GPS' | 'Preview') => Promise<boolean>; stopRide: (save?: boolean) => void;
  stats: LiveStats; nav: NavState; currentPosition: Coordinate; trail: Coordinate[];
  packets: PacketLog[]; toasts: ToastMessage[]; notify: (title: string, detail?: string, tone?: ToastMessage['tone']) => void; dismissToast: (id: number) => void;
};

const NavPodContext = createContext<NavPodContextValue | null>(null);

function makeRuntime(battery: number): Runtime {
  return { progress: 0, speed: 0, elapsed: 0, maximumSpeed: 0, distance: 0, heading: null, altitude: null, accuracy: null, lastGps: null, lastGpsAt: 0, offRouteCount: 0, rerouting: false, startedAt: Date.now(), batteryStart: battery, finalized: false };
}

function navigationAt(route: Route, progress: number, offRoute = false, recalculating = false): NavState {
  let index = route.steps.findIndex((step, i) => i > 0 && step.atDistance > progress + 3);
  if (index < 0) index = Math.max(0, route.steps.length - 1);
  const next = route.steps[index] || route.steps[0];
  const remaining = Math.max(0, route.distance - progress);
  return {
    stepIndex: index, distanceToNext: Math.max(0, (next?.atDistance || route.distance) - progress),
    progress: route.distance ? Math.min(1, progress / route.distance) : 0,
    direction: next?.direction || 'straight', street: next?.street || route.destination.name,
    eta: Date.now() + (route.distance ? route.duration * remaining / route.distance : 0) * 1000,
    offRoute, arrived: false, recalculating,
  };
}

export function NavPodProvider({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState<AppTab>('home');
  const [settings, setSettings] = useState<Settings>(() => loadStored('settings', DEFAULT_SETTINGS));
  const [device, setDevice] = useState<DeviceState>(() => ({ ...INITIAL_DEVICE, name: loadStored('device-profile', { name: INITIAL_DEVICE.name }).name }));
  const [origin, setOrigin] = useState<Place>(() => loadStored('origin', ORIGIN));
  const [favorites, setFavorites] = useState<Place[]>(() => loadArray('favorites', SAVED_PLACES));
  const [recentPlaces, setRecentPlaces] = useState<Place[]>(() => loadArray('recent-places', [QUICK_PLACES[0], QUICK_PLACES[1], QUICK_PLACES[3]]));
  const [rides, setRides] = useState<Ride[]>(() => loadArray('rides', SEED_RIDES));
  const [route, setRoute] = useState<Route | null>(() => loadStored<Route | null>('draft-route', null));
  const [routeCache, setRouteCache] = useState<Route[]>(() => loadArray('route-cache', [OFFLINE_ROUTE]));
  const [planning, setPlanning] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [rideActive, setRideActive] = useState(false);
  const [rideMode, setRideMode] = useState<'GPS' | 'Preview'>('Preview');
  const [stats, setStats] = useState<LiveStats>(EMPTY_STATS);
  const [nav, setNav] = useState<NavState>(EMPTY_NAV);
  const [currentPosition, setCurrentPosition] = useState<Coordinate>(ORIGIN.coordinate);
  const [trail, setTrail] = useState<Coordinate[]>([]);
  const [packets, setPackets] = useState<PacketLog[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const runtime = useRef<Runtime>(makeRuntime(device.battery));
  const trailRef = useRef<Coordinate[]>(trail); trailRef.current = trail;
  const routeRef = useRef(route); routeRef.current = route;
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const deviceRef = useRef(device); deviceRef.current = device;
  const activeRef = useRef(rideActive); activeRef.current = rideActive;
  const watchId = useRef<number | null>(null);
  const speechKeys = useRef(new Set<string>());
  const lastTransmission = useRef({ at: 0, distance: -1, step: -1 });
  const lastBleError = useRef(0);
  const previousBattery = useRef(device.battery);

  const notify = useCallback((title: string, detail?: string, tone: ToastMessage['tone'] = 'default') => {
    const id = Date.now() + Math.random();
    setToasts(items => [...items.slice(-2), { id, title, detail, tone }]);
    setTimeout(() => setToasts(items => items.filter(item => item.id !== id)), 4200);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts(items => items.filter(item => item.id !== id)), []);

  const ble = useRef<BleManager | null>(null);
  if (!ble.current) ble.current = new BleManager(
    patch => setDevice(current => ({ ...current, ...patch })),
    entry => setPackets(current => [entry, ...current].slice(0, 50)),
  );

  useEffect(() => { store('settings', settings); ble.current?.setAutoReconnect(settings.autoReconnect); }, [settings]);
  useEffect(() => { store('favorites', favorites); }, [favorites]);
  useEffect(() => { store('recent-places', recentPlaces.slice(0, 8)); }, [recentPlaces]);
  useEffect(() => { store('rides', rides); }, [rides]);
  useEffect(() => { store('route-cache', routeCache.slice(0, 10)); }, [routeCache]);
  useEffect(() => { store('draft-route', route); }, [route]);
  useEffect(() => { store('origin', origin); }, [origin]);
  useEffect(() => { store('device-profile', { name: device.name }); }, [device.name]);

  const connectDemo = useCallback(async () => {
    try { await ble.current?.connectDemo(); notify('Bench device connected', 'Local protocol emulator · no physical hardware', 'success'); }
    catch (error: any) { notify('Connection failed', error.message, 'warning'); }
  }, [notify]);

  const connectPhysical = useCallback(async () => {
    try { await ble.current?.connectWebBluetooth(); notify('NavPod connected', 'GATT services connected through the system Bluetooth link', 'success'); }
    catch (error: any) { if (error?.name !== 'NotFoundError') notify('Could not connect', error.message, 'warning'); }
  }, [notify]);

  const disconnectDevice = useCallback(async () => { await ble.current?.disconnect(); notify('Device disconnected'); }, [notify]);

  const renameDevice = useCallback(async (name: string) => {
    if (!name.trim()) throw new Error('Enter a device name');
    if (deviceRef.current.connection !== 'connected') throw new Error('Connect the device before renaming it');
    await ble.current?.renameDevice(name.trim());
    notify('Device renamed', name.trim(), 'success');
  }, [notify]);

  const factoryReset = useCallback(async () => {
    if (deviceRef.current.connection !== 'connected') throw new Error('Connect the device first');
    await ble.current?.factoryReset();
    setDevice(current => ({ ...current, name: 'NavPod One' }));
    notify('Factory reset command acknowledged', 'Ride history and app settings were not erased.', 'success');
  }, [notify]);

  const setDemoBattery = useCallback((value: number) => ble.current?.setDemoBattery(value), []);
  const setDemoCharging = useCallback((charging: boolean) => ble.current?.setDemoCharging(charging), []);

  useEffect(() => {
    const previous = previousBattery.current;
    if (device.connection === 'connected') {
      const threshold = [20, 10, 5].find(level => previous > level && device.battery <= level);
      if (threshold) notify(`Device battery at ${device.battery}%`, threshold <= 5 ? 'Critical · charge before riding' : 'Low battery · charge before your next ride', 'warning');
    }
    previousBattery.current = device.battery;
  }, [device.battery, device.connection, notify]);

  useEffect(() => {
    if (device.connection !== 'connected') return;
    const timer = setTimeout(() => {
      ble.current?.sendDisplaySettings(settings).then(sent => { if (sent) setDevice(d => ({ ...d, packetsSent: d.packetsSent + 1 })); }).catch((error: Error) => notify('Display settings not acknowledged', error.message, 'warning'));
    }, 700);
    return () => clearTimeout(timer);
  }, [settings.brightness, settings.displayTimeout, settings.vibration, device.connection, notify]);

  const locateOrigin = useCallback(async (): Promise<Place> => {
    if (!navigator.geolocation) throw new Error('Location is not supported by this browser');
    const position = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }));
    const place: Place = { id: 'current-location', name: 'Current location', address: `${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)} · ±${Math.round(position.coords.accuracy)} m`, coordinate: { lat: position.coords.latitude, lng: position.coords.longitude } };
    setOrigin(place); return place;
  }, []);

  const toggleFavorite = useCallback((place: Place) => {
    setFavorites(current => {
      const exists = current.some(item => item.id === place.id || (item.name === place.name && item.address === place.address));
      if (exists) { notify('Removed from favorites', place.name); return current.filter(item => item.id !== place.id); }
      notify('Saved to favorites', place.name, 'success');
      return [...current, { ...place, id: place.id.startsWith('osm-') ? `fav-${place.id}` : place.id, kind: 'favorite' }];
    });
  }, [notify]);

  const plan = useCallback(async (destination: Place): Promise<Route | null> => {
    setPlanning(true); setRouteError(null);
    try {
      const result = await planRoute(origin, destination, settingsRef.current);
      setRoute(result); setRouteCache(current => [result, ...current.filter(item => item.id !== result.id)].slice(0, 10));
      setRecentPlaces(current => [{ ...destination, kind: 'recent' as const }, ...current.filter(item => item.id !== destination.id)].slice(0, 8));
      return result;
    } catch (error: any) {
      const cached = routeCache.find(item => item.destination.id === destination.id || distanceBetween(item.destination.coordinate, destination.coordinate) < 100);
      if (cached) {
        const result = { ...cached, id: `cached-${Date.now()}`, origin, createdAt: Date.now(), provider: 'Offline cache' as const };
        setRoute(result); notify('Using cached route', 'Live routing was unavailable. Route preferences may differ.', 'warning'); return result;
      }
      const message = error?.name === 'AbortError' ? 'Routing timed out. Check your connection or use the offline ride.' : error.message;
      setRouteError(message || 'Could not calculate this route'); return null;
    } finally { setPlanning(false); }
  }, [origin, routeCache, notify]);

  const useOfflineRoute = useCallback(() => {
    const offline = { ...OFFLINE_ROUTE, createdAt: Date.now(), id: `offline-${Date.now()}` };
    setRoute(offline); setRouteError(null); setRecentPlaces(current => [offline.destination, ...current.filter(p => p.id !== offline.destination.id)]);
  }, []);

  const saveCurrentRide = useCallback((mode: 'GPS' | 'Preview') => {
    const run = runtime.current;
    const activeRoute = routeRef.current;
    if (run.finalized || !activeRoute || (run.elapsed < 2 && run.distance < 10)) return;
    run.finalized = true;
    const endedAt = Date.now();
    const ride: Ride = {
      id: `ride-${endedAt}`, name: activeRoute.name, startedAt: run.startedAt, endedAt,
      distance: Math.round(run.distance), duration: Math.round(run.elapsed),
      averageSpeed: run.elapsed ? run.distance / 1000 / (run.elapsed / 3600) : 0,
      maximumSpeed: run.maximumSpeed, destination: activeRoute.destination.name,
      coordinates: trailRef.current.length > 1 ? trailRef.current : activeRoute.coordinates.filter((_, i) => i % Math.max(1, Math.floor(activeRoute.coordinates.length / 100)) === 0),
      batteryStart: run.batteryStart, batteryEnd: deviceRef.current.battery, mode,
    };
    setRides(current => [ride, ...current]);
  }, []);

  const stopRide = useCallback((save = true) => {
    if (save) saveCurrentRide(rideMode);
    else runtime.current.finalized = true;
    if (watchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null; activeRef.current = false; setRideActive(false); setTab('search');
    window.speechSynthesis?.cancel();
    notify(save ? 'Ride saved to history' : 'Navigation cancelled', save ? routeRef.current?.destination.name : undefined, save ? 'success' : 'default');
  }, [rideMode, saveCurrentRide, notify]);

  const startRide = useCallback(async (selectedRoute: Route, mode: 'GPS' | 'Preview') => {
    let start = selectedRoute.origin.coordinate;
    if (mode === 'GPS') {
      try {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          if (!navigator.geolocation) return reject(new Error('GPS is unavailable. Use route preview instead.'));
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 });
        });
        start = { lat: position.coords.latitude, lng: position.coords.longitude };
        const nearest = nearestRoutePosition(selectedRoute, start);
        if (nearest.distance > 150) notify('You are away from the planned start', 'Ride anyway and NavPod will recalculate when you move off route.', 'warning');
      } catch (error: any) { notify('GPS fix required', error.message || 'Enable location services, or start a route preview.', 'warning'); return false; }
    }
    runtime.current = makeRuntime(deviceRef.current.battery);
    runtime.current.lastGps = start;
    setCurrentPosition(start); setTrail([start]); setStats(EMPTY_STATS); setNav(navigationAt(selectedRoute, 0));
    setRideMode(mode); setRoute(selectedRoute); setRideActive(true); activeRef.current = true; setTab('ride');
    speechKeys.current.clear(); lastTransmission.current = { at: 0, distance: -1, step: -1 };
    if (deviceRef.current.connection !== 'connected') notify('Phone navigation active', 'NavPod display is not connected; guidance remains on this screen.', 'warning');
    else notify(mode === 'Preview' ? 'Route preview started' : 'Navigation started', mode === 'Preview' ? 'Bench playback at 6× speed' : 'Live GPS guidance', 'success');
    return true;
  }, [notify]);

  // GPS watcher: actual fixes drive distance, speed, heading, accuracy and rerouting.
  useEffect(() => {
    if (!rideActive || rideMode !== 'GPS' || !route) return;
    if (!navigator.geolocation) return;
    const recalculate = async (point: Coordinate, activeRoute: Route) => {
      const run = runtime.current;
      if (run.rerouting) return;
      run.rerouting = true; setNav(current => ({ ...current, recalculating: true }));
      try {
        const from: Place = { id: 'gps-reroute', name: 'Current location', address: 'Live GPS position', coordinate: point };
        const updated = await planRoute(from, activeRoute.destination, settingsRef.current);
        setRoute(updated); routeRef.current = updated; run.progress = 0; run.offRouteCount = 0;
        setNav(navigationAt(updated, 0)); notify('Route recalculated', formatDistance(updated.distance, settingsRef.current.units), 'success');
      } catch (error: any) { notify('Recalculation failed', error.message, 'warning'); }
      finally { run.rerouting = false; setNav(current => ({ ...current, recalculating: false })); }
    };
    watchId.current = navigator.geolocation.watchPosition(position => {
      const run = runtime.current, activeRoute = routeRef.current;
      if (!activeRoute || run.finalized) return;
      const point = { lat: position.coords.latitude, lng: position.coords.longitude };
      const now = position.timestamp || Date.now();
      const delta = run.lastGps ? distanceBetween(run.lastGps, point) : 0;
      const seconds = run.lastGpsAt ? Math.max(0.1, (now - run.lastGpsAt) / 1000) : 1;
      if (position.coords.accuracy < 100 && delta < 250 && delta > 1.5) run.distance += delta;
      const nearest = nearestRoutePosition(activeRoute, point);
      const offRoute = nearest.distance > 65;
      if (!offRoute) run.progress = Math.max(run.progress, nearest.progress);
      run.offRouteCount = offRoute ? run.offRouteCount + 1 : 0;
      run.speed = position.coords.speed !== null && position.coords.speed >= 0 ? position.coords.speed * 3.6 : Math.min(160, delta / seconds * 3.6);
      run.maximumSpeed = Math.max(run.maximumSpeed, run.speed);
      run.heading = position.coords.heading; run.altitude = position.coords.altitude; run.accuracy = position.coords.accuracy;
      run.lastGps = point; run.lastGpsAt = now;
      setCurrentPosition(point); setTrail(current => [...current.slice(-1499), point]);
      setNav(navigationAt(activeRoute, run.progress, offRoute, run.rerouting));
      if (run.offRouteCount >= 3 && !run.rerouting) recalculate(point, activeRoute);
      if (distanceBetween(point, activeRoute.destination.coordinate) < 28) {
        setNav(current => ({ ...current, arrived: true, direction: 'arrive', distanceToNext: 0 }));
        saveCurrentRide('GPS'); setRideActive(false); activeRef.current = false;
        if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
        notify('You have arrived', activeRoute.destination.name, 'success');
      }
    }, error => notify('GPS signal issue', error.message, 'warning'), { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
    return () => { if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current); watchId.current = null; };
  }, [rideActive, rideMode, route?.id, notify, saveCurrentRide]);

  // Clock and deterministic preview playback. GPS mode only advances ride time here.
  useEffect(() => {
    if (!rideActive || !route) return;
    let previous = performance.now();
    const timer = setInterval(() => {
      const now = performance.now(), dt = Math.min(0.6, (now - previous) / 1000); previous = now;
      const run = runtime.current, activeRoute = routeRef.current;
      if (!activeRoute || run.finalized) return;
      if (rideMode === 'Preview') {
        run.speed = Math.max(18, 37 + Math.sin(run.elapsed / 8) * 9 + Math.sin(run.elapsed / 2.7) * 3);
        run.elapsed += dt * PREVIEW_RATE;
        run.progress = Math.min(activeRoute.distance, run.progress + run.speed / 3.6 * dt * PREVIEW_RATE);
        run.distance = run.progress; run.maximumSpeed = Math.max(run.maximumSpeed, run.speed);
        const point = positionAlongRoute(activeRoute, run.progress);
        run.heading = bearingBetween(point, positionAlongRoute(activeRoute, Math.min(activeRoute.distance, run.progress + 8)));
        setCurrentPosition(point); setTrail(current => [...current.slice(-1499), point]);
        setNav(navigationAt(activeRoute, run.progress));
        if (run.progress >= activeRoute.distance - 2) {
          setNav(current => ({ ...current, arrived: true, direction: 'arrive', distanceToNext: 0, progress: 1 }));
          saveCurrentRide('Preview'); setRideActive(false); activeRef.current = false;
          notify('You have arrived', activeRoute.destination.name, 'success');
        }
      } else run.elapsed += dt;
      setStats({ speed: run.speed, averageSpeed: run.elapsed ? run.distance / 1000 / (run.elapsed / 3600) : 0, maximumSpeed: run.maximumSpeed, distance: run.distance, elapsed: run.elapsed, heading: run.heading, altitude: run.altitude, accuracy: run.accuracy });
    }, 250);
    return () => clearInterval(timer);
  }, [rideActive, rideMode, route?.id, notify, saveCurrentRide]);

  // Distance- and event-throttled BLE writes keep latency low without flooding the link.
  useEffect(() => {
    if (!rideActive || device.connection !== 'connected' || !route) return;
    const step = route.steps[nav.stepIndex];
    const now = Date.now();
    const bucket = Math.round(nav.distanceToNext / 10);
    const previous = lastTransmission.current;
    if (previous.step === nav.stepIndex && previous.distance === bucket && now - previous.at < 5000) return;
    lastTransmission.current = { at: now, distance: bucket, step: nav.stepIndex };
    ble.current?.sendNavigation({ direction: nav.direction, distance: nav.distanceToNext, street: nav.street, eta: nav.eta, speedLimit: step?.speedLimit || 0, battery: device.battery }).then(sent => {
      if (sent) setDevice(current => ({ ...current, packetsSent: current.packetsSent + 1 }));
    }).catch((error: Error) => {
      if (now - lastBleError.current > 10000) { lastBleError.current = now; notify('Display packet not acknowledged', error.message, 'warning'); }
    });
  }, [nav.stepIndex, Math.round(nav.distanceToNext / 10), nav.eta, rideActive, device.connection, device.battery, route, notify]);

  useEffect(() => {
    if (!settings.voice && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  }, [settings.voice]);

  // Short, rider-safe prompts. Vibration remains available when voice is disabled.
  useEffect(() => {
    if (!rideActive || !route) return;
    const step = route.steps[nav.stepIndex]; if (!step) return;
    const threshold = nav.distanceToNext <= 45 ? 45 : nav.distanceToNext <= 220 ? 220 : null;
    if (!threshold) return;
    const key = `${route.id}-${step.id}-${threshold}`;
    if (speechKeys.current.has(key)) return;
    speechKeys.current.add(key);
    const prompt = nav.direction === 'arrive' ? 'Destination ahead' : nav.direction === 'uturn' ? 'Take U-turn' : ['left', 'slight-left', 'sharp-left'].includes(nav.direction) ? 'Turn left' : ['right', 'slight-right', 'sharp-right'].includes(nav.direction) ? 'Turn right' : 'Continue straight';
    if (settings.voice && settings.sound && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(threshold === 45 && nav.direction !== 'arrive' ? `Now, ${prompt.toLowerCase()}` : prompt);
      utterance.volume = settings.volume / 100;
      utterance.rate = settings.speechRate === 'very-fast' ? 1.5 : settings.speechRate === 'fast' ? 1.22 : 1;
      window.speechSynthesis.speak(utterance);
    }
    if (settings.vibration > 0 && 'vibrate' in navigator) navigator.vibrate(threshold === 45 ? [90, 60, 90] : [70]);
  }, [nav.stepIndex, Math.round(nav.distanceToNext / 20), rideActive, settings.voice, settings.sound, settings.volume, settings.speechRate, settings.vibration, route]);

  const deleteRide = useCallback((id: string) => { setRides(current => current.filter(ride => ride.id !== id)); notify('Ride deleted'); }, [notify]);
  const clearRides = useCallback(() => { setRides([]); notify('Ride history cleared'); }, [notify]);
  const updateSettings = useCallback((patch: Partial<Settings>) => setSettings(current => ({ ...current, ...patch })), []);

  const value = useMemo<NavPodContextValue>(() => ({
    tab, setTab, settings, updateSettings, device, connectDemo, connectPhysical, disconnectDevice, renameDevice, factoryReset, setDemoBattery, setDemoCharging,
    origin, locateOrigin, favorites, recentPlaces, toggleFavorite, plan, planning, routeError, route, setRoute, useOfflineRoute,
    rides, deleteRide, clearRides, rideActive, rideMode, startRide, stopRide, stats, nav, currentPosition, trail, packets, toasts, notify, dismissToast,
  }), [tab, settings, updateSettings, device, connectDemo, connectPhysical, disconnectDevice, renameDevice, factoryReset, setDemoBattery, setDemoCharging, origin, locateOrigin, favorites, recentPlaces, toggleFavorite, plan, planning, routeError, route, planning, useOfflineRoute, rides, deleteRide, clearRides, rideActive, rideMode, startRide, stopRide, stats, nav, currentPosition, trail, packets, toasts, notify, dismissToast]);

  return <NavPodContext.Provider value={value}>{children}</NavPodContext.Provider>;
}

export function useNavPod() {
  const value = useContext(NavPodContext);
  if (!value) throw new Error('useNavPod must be used inside NavPodProvider');
  return value;
}
