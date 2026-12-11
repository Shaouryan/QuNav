import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect } from 'react';
import { BottomNav, Toasts } from './components/ui';
import DeviceScreen from './screens/DeviceScreen';
import HistoryScreen from './screens/HistoryScreen';
import HomeScreen from './screens/HomeScreen';
import RideScreen from './screens/RideScreen';
import SearchScreen from './screens/SearchScreen';
import SettingsScreen from './screens/SettingsScreen';
import { NavPodProvider, useNavPod } from './state/NavPodContext';
import './screens/screens.css';
import './screens/premium.css';
import './screens/navigation-display.css';

function NavPodApp() {
  const { tab, setTab, toasts, dismissToast } = useNavPod();
  const reduced = useReducedMotion();
  useEffect(() => { if (tab !== 'ride') window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }); }, [tab, reduced]);

  return <div className={tab === 'ride' ? 'app-shell ride-active' : 'app-shell'}>
    {tab === 'ride' ? <RideScreen /> : <div className="app-content"><AnimatePresence mode="wait">
      <motion.div key={tab} initial={{ opacity: 0, y: reduced ? 0 : 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -8 }} transition={{ duration: .24, ease: 'easeOut' }}>
        {tab === 'home' && <HomeScreen />}
        {tab === 'search' && <SearchScreen />}
        {tab === 'rides' && <HistoryScreen />}
        {tab === 'device' && <DeviceScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </motion.div>
    </AnimatePresence></div>}
    {tab !== 'ride' && <BottomNav tab={tab} onChange={setTab} />}
    <Toasts toasts={toasts} dismiss={dismissToast} />
  </div>;
}

export default function App() {
  return <NavPodProvider><NavPodApp /></NavPodProvider>;
}
