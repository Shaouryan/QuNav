import { motion } from 'framer-motion';
import { ArrowRight, Bluetooth, ChevronRight, Clock3, Cpu, Heart, LoaderCircle, MapPin, Navigation, Radio, Search } from 'lucide-react';
import { useState } from 'react';
import { BatteryGlyph, Brand, Modal, SignalGlyph } from '../components/ui';
import { useNavPod } from '../state/NavPodContext';

function signalLabel(rssi: number | null) {
  if (rssi === null) return 'Unavailable';
  return rssi > -55 ? 'Excellent' : rssi > -67 ? 'Good' : rssi > -78 ? 'Fair' : 'Weak';
}

function EmptyDeviceIllustration() {
  return <div className="empty-device-illustration" aria-hidden="true"><svg viewBox="0 0 180 120"><circle cx="90" cy="58" r="43" fill="#181818" stroke="#303030" strokeWidth="2" /><circle cx="90" cy="58" r="33" fill="#0D0D0D" stroke="#262626" /><path d="M90 36v44M90 45l13-9v14l-13 8 13 8v14l-13-9" fill="none" stroke="#3B82F6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><path d="M39 35c-9 12-9 34 0 46M141 35c9 12 9 34 0 46M27 23c-16 20-16 50 0 70M153 23c16 20 16 50 0 70" fill="none" stroke="#292929" strokeWidth="2" strokeLinecap="round" /></svg></div>;
}

export default function HomeScreen() {
  const { device, recentPlaces, favorites, setTab, connectDemo, connectPhysical } = useNavPod();
  const [connectOpen, setConnectOpen] = useState(false);
  const [busy, setBusy] = useState<'physical' | 'demo' | null>(null);
  const connected = device.connection === 'connected';
  const customFavorites = favorites.filter(place => place.kind === 'favorite');

  const connect = async (mode: 'physical' | 'demo') => {
    setBusy(mode);
    if (mode === 'physical') await connectPhysical(); else await connectDemo();
    setBusy(null); setConnectOpen(false);
  };

  return <motion.div className="home-dashboard" initial="hidden" animate="visible" variants={{ hidden: {}, visible: { transition: { staggerChildren: .07 } } }}>
    <motion.header className="home-appbar" variants={{ hidden: { opacity: 0, y: -10 }, visible: { opacity: 1, y: 0 } }}>
      <Brand />
      <button className="home-connection-chip" onClick={() => connected ? setTab('device') : setConnectOpen(true)}>
        <i className={connected ? 'connected' : ''} /><span>{connected ? device.name : 'Not connected'}</span><ChevronRight size={14} />
      </button>
    </motion.header>

    <motion.section className="dashboard-heading" variants={{ hidden: { opacity: 0, y: 15 }, visible: { opacity: 1, y: 0 } }}>
      <p>YOUR NAVPOD</p><h1>Ready to ride?</h1>
    </motion.section>

    <motion.section className={connected ? 'premium-device-card is-connected' : 'premium-device-card'} variants={{ hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0 } }}>
      {connected ? <>
        <div className="premium-device-head"><span className="device-product-icon"><Navigation size={22} fill="currentColor" /></span><div><h2>{device.name}</h2><p><i />Connected{device.mode === 'demo' ? ' · Bench' : ''}</p></div><button className="icon-button subtle" onClick={() => setTab('device')} aria-label="Open device details"><ChevronRight size={19} /></button></div>
        <div className="premium-device-metrics">
          <div><BatteryGlyph level={device.battery} charging={device.charging} size="lg" /><span>Battery</span><strong>{device.battery}%{device.charging && <small>Charging</small>}</strong></div>
          <div><SignalGlyph rssi={device.rssi} /><span>BLE signal</span><strong>{signalLabel(device.rssi)}{device.rssi !== null && <small>{device.rssi} dBm</small>}</strong></div>
          <div><Cpu size={21} /><span>Firmware</span><strong>{device.firmware}<small>Current version</small></strong></div>
        </div>
      </> : <div className="empty-device-state"><EmptyDeviceIllustration /><h2>No NavPod connected</h2><p>Connect your display to see navigation while you ride.</p><button className="primary-button" onClick={() => setConnectOpen(true)}><Bluetooth size={18} />Connect Device</button></div>}
    </motion.section>

    <motion.button className="start-ride-button" onClick={() => setTab('search')} variants={{ hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0 } }} whileTap={{ scale: .98 }}>
      <span><Navigation size={20} fill="currentColor" /></span><strong>Start Ride</strong><ArrowRight size={19} />
    </motion.button>

    <motion.section className="destination-actions" variants={{ hidden: {}, visible: { transition: { staggerChildren: .06 } } }}>
      <motion.button className="home-action-card search-action" onClick={() => setTab('search')} variants={{ hidden: { opacity: 0, y: 14 }, visible: { opacity: 1, y: 0 } }} whileTap={{ scale: .985 }}>
        <span className="home-action-icon"><Search size={21} /></span><span><strong>Search Destination</strong><small>Find places across India</small></span><ChevronRight size={18} />
      </motion.button>
      <motion.button className="home-action-card" onClick={() => setTab('search')} variants={{ hidden: { opacity: 0, y: 14 }, visible: { opacity: 1, y: 0 } }} whileTap={{ scale: .985 }}>
        <span className="home-action-icon"><Clock3 size={20} /></span><span><strong>Recent Destinations</strong>{recentPlaces.length ? <small>{recentPlaces.slice(0, 2).map(place => place.name).join(' · ')}</small> : <small>No recent destinations</small>}</span><ChevronRight size={18} />
      </motion.button>
      <motion.button className="home-action-card" onClick={() => setTab('search')} variants={{ hidden: { opacity: 0, y: 14 }, visible: { opacity: 1, y: 0 } }} whileTap={{ scale: .985 }}>
        <span className="home-action-icon"><Heart size={20} /></span><span><strong>Favorites</strong>{customFavorites.length ? <small>{customFavorites.slice(0, 2).map(place => place.name).join(' · ')}</small> : <small>No favorite places yet</small>}</span><ChevronRight size={18} />
      </motion.button>
    </motion.section>

    {recentPlaces.length > 0 && <motion.button className="home-last-destination" onClick={() => setTab('search')} variants={{ hidden: { opacity: 0 }, visible: { opacity: 1 } }}><MapPin size={16} /><span>Last destination</span><strong>{recentPlaces[0].name}</strong><ArrowRight size={15} /></motion.button>}

    <Modal open={connectOpen} onClose={() => { if (!busy) setConnectOpen(false); }} title="Connect Device">
      <p className="modal-intro">Select your NavPod display. Keep it nearby and powered on.</p>
      <button className="connect-option" disabled={!!busy} onClick={() => connect('physical')}><span className="connect-option-icon"><Bluetooth size={23} /></span><span><strong>{busy === 'physical' ? 'Connecting…' : 'NavPod Device'}</strong><small>Physical display · Web Bluetooth</small></span>{busy === 'physical' ? <LoaderCircle className="spin" size={18} /> : <ChevronRight size={18} />}</button>
      <button className="connect-option" disabled={!!busy} onClick={() => connect('demo')}><span className="connect-option-icon"><Cpu size={23} /></span><span><strong>{busy === 'demo' ? 'Connecting…' : 'NavPod Bench'}</strong><small>Local device simulator</small></span><span className="bench-tag">SIMULATOR</span></button>
      {!('bluetooth' in navigator) && <div className="compatibility-note"><Radio size={16} /><span>This browser does not support physical Web Bluetooth connections. You can still use NavPod Bench.</span></div>}
    </Modal>
  </motion.div>;
}
