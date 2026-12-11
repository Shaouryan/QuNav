import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Compass, Flag, Gauge, Satellite, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { BatteryGlyph, Segmented, SignalGlyph, Toggle } from '../components/ui';
import { formatDistance, formatSpeed } from '../lib/navigation';
import { useNavPod } from '../state/NavPodContext';
import NavigationDisplay from './NavigationDisplay';

function elapsedLabel(total: number) {
  const seconds = Math.floor(total % 60), minutes = Math.floor(total / 60) % 60, hours = Math.floor(total / 3600);
  return `${hours ? `${hours}:` : ''}${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function RideScreen() {
  const { route, nav, stats, settings, updateSettings, device, rideMode, rideActive, stopRide, setTab, currentPosition } = useNavPod();
  const [page, setPage] = useState(0);
  const [direction, setDirection] = useState(1);
  const touch = useRef({ x: 0, y: 0 });
  const wakeLock = useRef<any>(null);
  const reduced = useReducedMotion();

  const go = (next: number) => {
    const value = Math.max(0, Math.min(3, next));
    setDirection(value > page ? 1 : -1);
    setPage(value);
  };

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') go(page + 1);
      if (event.key === 'ArrowLeft') go(page - 1);
    };
    const physicalButton = (event: Event) => {
      const button = (event as CustomEvent<string>).detail;
      if (button === 'right') go(page + 1);
      if (button === 'left') go(page - 1);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('navpod:button', physicalButton);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('navpod:button', physicalButton); };
  }, [page]);

  useEffect(() => {
    const request = async () => {
      try { if ('wakeLock' in navigator) wakeLock.current = await (navigator as any).wakeLock.request('screen'); } catch { /* Browser policy may deny wake lock. */ }
    };
    request();
    const visibility = () => { if (document.visibilityState === 'visible') request(); };
    document.addEventListener('visibilitychange', visibility);
    return () => { wakeLock.current?.release?.(); document.removeEventListener('visibilitychange', visibility); };
  }, []);

  useEffect(() => {
    if (!nav.arrived) return;
    const timer = setTimeout(() => setTab('home'), 3000);
    return () => clearTimeout(timer);
  }, [nav.arrived, setTab]);

  const touchStart = (event: TouchEvent) => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; };
  const touchEnd = (event: TouchEvent) => {
    const dx = event.changedTouches[0].clientX - touch.current.x, dy = event.changedTouches[0].clientY - touch.current.y;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.25) go(page + (dx < 0 ? 1 : -1));
  };

  if (!route) return null;
  const heading = stats.heading;
  const cardinal = heading === null ? '—' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(heading / 45) % 8];
  const speedUnit = settings.units === 'metric' ? 'km/h' : 'mph';
  const altitude = stats.altitude === null ? '—' : settings.units === 'metric' ? `${Math.round(stats.altitude)} m` : `${Math.round(stats.altitude * 3.28084)} ft`;

  return (
    <main className="ride-screen tft-ride-screen" onTouchStart={touchStart} onTouchEnd={touchEnd}>
      <AnimatePresence>
        {nav.arrived && (
          <motion.section className="tft-arrival" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .6 }}>
            <motion.div initial={{ opacity: 0, scale: .9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: .4 }}>
              <Check size={22} strokeWidth={1.7} /><span>Arrived</span>
            </motion.div>
          </motion.section>
        )}
      </AnimatePresence>

      {!nav.arrived && (
        <AnimatePresence mode="wait" custom={direction}>
          {page === 0 && (
            <motion.section
              className="tft-page"
              key="navigation"
              initial={{ opacity: 0, x: reduced ? 0 : direction * 36 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: reduced ? 0 : direction * -36 }}
              transition={{ duration: .25, ease: 'easeInOut' }}
            >
              <NavigationDisplay key={route.id} route={route} nav={nav} stats={stats} position={currentPosition} units={settings.units} />
            </motion.section>
          )}

          {page === 1 && (
            <motion.section className="swipe-page stats-page" key="stats" initial={{ opacity: 0, x: reduced ? 0 : direction * 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduced ? 0 : direction * -60 }} transition={{ duration: .25, ease: 'easeInOut' }}>
              <RidePageHeader index="02" title="Ride stats" />
              <div className="speed-readout"><Gauge size={25} /><strong>{formatSpeed(stats.speed, settings.units)}</strong><span>{speedUnit}</span><small>{rideMode === 'Preview' ? '6× ROUTE PREVIEW' : 'LIVE GPS SPEED'}</small></div>
              <div className="ride-stat-grid"><RideStat label="Average speed" value={formatSpeed(stats.averageSpeed, settings.units)} unit={speedUnit} /><RideStat label="Trip distance" value={formatDistance(stats.distance, settings.units, true)} /><RideStat label="Ride time" value={elapsedLabel(stats.elapsed)} /><RideStat label="Maximum speed" value={formatSpeed(stats.maximumSpeed, settings.units)} unit={speedUnit} /></div>
              <div className="telemetry-strip"><div><BatteryGlyph level={device.battery} charging={device.charging} /><span><small>DISPLAY BATTERY</small><strong>{device.connection === 'connected' ? `${device.battery}%` : 'Not connected'}</strong></span></div><div><SignalGlyph rssi={device.rssi} /><span><small>BLUETOOTH SIGNAL</small><strong>{device.rssi === null ? 'Not exposed' : `${device.rssi} dBm`}</strong></span></div></div>
              <PageFooter page={1} />
            </motion.section>
          )}

          {page === 2 && (
            <motion.section className="swipe-page compass-page" key="compass" initial={{ opacity: 0, x: reduced ? 0 : direction * 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduced ? 0 : direction * -60 }} transition={{ duration: .25, ease: 'easeInOut' }}>
              <RidePageHeader index="03" title="Compass" />
              <div className="compass-wrap"><motion.div className="compass-dial" animate={{ rotate: -(heading || 0) }} transition={{ type: 'spring', stiffness: 80, damping: 18 }}>{Array.from({ length: 36 }, (_, i) => <i key={i} className={i % 9 === 0 ? 'major' : ''} style={{ transform: `rotate(${i * 10}deg)` }} />)}<span className="compass-n">N</span><span className="compass-e">E</span><span className="compass-s">S</span><span className="compass-w">W</span></motion.div><div className="compass-needle"><Compass size={34} /></div><div className="compass-heading"><strong>{heading === null ? '—' : Math.round(heading)}°</strong><span>{cardinal}</span></div></div>
              <div className="gps-grid"><RideStat label="Altitude" value={altitude} /><RideStat label="GPS accuracy" value={stats.accuracy === null ? rideMode === 'Preview' ? 'Simulated' : 'Waiting' : `± ${Math.round(stats.accuracy)} m`} /></div>
              <div className="gps-note"><Satellite size={16} /><span>{rideMode === 'Preview' ? 'Heading follows route geometry. Altitude and accuracy are not fabricated.' : 'Heading, altitude and accuracy come from the latest GPS position.'}</span></div>
              <PageFooter page={2} />
            </motion.section>
          )}

          {page === 3 && (
            <motion.section className="swipe-page display-page" key="display" initial={{ opacity: 0, x: reduced ? 0 : direction * 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduced ? 0 : direction * -60 }} transition={{ duration: .25, ease: 'easeInOut' }}>
              <RidePageHeader index="04" title="Display" />
              <div className="display-controls"><label className="ride-brightness"><span><span>Brightness</span><strong>{settings.brightness}%</strong></span><input type="range" min="10" max="100" value={settings.brightness} onChange={e => updateSettings({ brightness: Number(e.target.value) })} /></label><div className="setting-row"><div><h3>Voice guidance</h3><p>{settings.voice ? 'Short spoken turn prompts' : 'Display and vibration only'}</p></div><Toggle label="Voice guidance" checked={settings.voice} onChange={value => updateSettings({ sound: value, voice: value })} /></div><div className="ride-timeout"><label>DISPLAY TIMEOUT</label><Segmented label="Display timeout" value={settings.displayTimeout} onChange={value => updateSettings({ displayTimeout: value })} options={[{ value: 0, label: 'Always' }, { value: 15, label: '15 sec' }, { value: 30, label: '30 sec' }, { value: 60, label: '60 sec' }]} /></div></div>
              <div className="end-ride-controls"><button className="danger-button full" disabled={!rideActive} onClick={() => stopRide(true)}><Flag size={18} />Save & end navigation</button><button className="discard-ride" disabled={!rideActive} onClick={() => stopRide(false)}><Trash2 size={14} />Discard this ride</button></div>
              <PageFooter page={3} />
            </motion.section>
          )}
        </AnimatePresence>
      )}
    </main>
  );
}

function RidePageHeader({ index, title }: { index: string; title: string }) {
  return <header className="ride-page-header"><span className="mono">{index} / 04</span><h1>{title}</h1><span className="swipe-hint">SWIPE</span></header>;
}
function RideStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return <div className="ride-stat"><span>{label}</span><strong>{value}</strong>{unit && <small>{unit}</small>}</div>;
}
function PageFooter({ page }: { page: number }) {
  return <div className="page-footer"><span>{[0, 1, 2, 3].map(i => <i key={i} className={i === page ? 'active' : ''} />)}</span><small>PHONE NAVIGATION ACTIVE</small></div>;
}
