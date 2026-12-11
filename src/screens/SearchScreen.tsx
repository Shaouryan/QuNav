import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Bookmark, Briefcase, Check, ChevronRight, CircleAlert, Clock3, CloudSun, Heart, Home, LoaderCircle, LocateFixed, MapPin, Navigation, Play, Route as RouteIcon, Search, Sparkles, Star, Sun, Wind, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DirectionArrow, LaneGuidance, RoutePlot, ScreenHeader, Segmented, Toggle } from '../components/ui';
import { OFFLINE_ROUTE, POPULAR_PLACES, QUICK_PLACES } from '../data';
import { destinationWeather, formatDistance, formatDuration, searchPlaces, weatherLabel } from '../lib/navigation';
import { useNavPod } from '../state/NavPodContext';
import type { Place, Settings, Weather } from '../types';

export default function SearchScreen() {
  const { origin, locateOrigin, favorites, recentPlaces, toggleFavorite, plan, planning, routeError, route, setRoute, useOfflineRoute, settings, updateSettings, startRide, device, notify, setTab } = useNavPod();
  const [query, setQuery] = useState(route?.destination.name || '');
  const [selected, setSelected] = useState<Place | null>(route?.destination || null);
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [optionsDirty, setOptionsDirty] = useState(false);
  const [starting, setStarting] = useState(false);
  const [locationBusy, setLocationBusy] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const hasRoute = route && selected;

  useEffect(() => {
    const value = query.trim();
    if (value.length < 2 || (selected && value === selected.name)) { setResults([]); setSearching(false); setSearchError(null); return; }
    setSearching(true); setSearchError(null);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try { const places = await searchPlaces(value); if (!controller.signal.aborted) setResults(places); }
      catch (error: any) { if (!controller.signal.aborted) { setResults([]); setSearchError(error.message || 'Live search unavailable'); } }
      finally { if (!controller.signal.aborted) setSearching(false); }
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, selected]);

  useEffect(() => {
    if (!selected) { setWeather(null); return; }
    let active = true; setWeatherLoading(true); setWeather(null);
    destinationWeather(selected).then(value => { if (active) setWeather(value); }).catch(() => { /* Weather is supplementary; route remains fully usable. */ }).finally(() => { if (active) setWeatherLoading(false); });
    return () => { active = false; };
  }, [selected?.id]);

  useEffect(() => {
    if (!optionsDirty || !selected) return;
    const timer = setTimeout(() => { plan(selected); setOptionsDirty(false); }, 420);
    return () => clearTimeout(timer);
  }, [optionsDirty, selected, plan]);

  const selectPlace = (place: Place) => {
    setSelected(place); setQuery(place.name); setResults([]); setSearchError(null); setOptionsDirty(false);
    plan(place);
  };

  const updateRouteOption = (patch: Partial<Settings>) => { updateSettings(patch); setOptionsDirty(true); };

  const begin = async (mode: 'GPS' | 'Preview') => {
    if (!route) return; setStarting(true); await startRide(route, mode); setStarting(false);
  };

  const useLocation = async () => {
    setLocationBusy(true);
    try { await locateOrigin(); if (selected) setOptionsDirty(true); notify('Start point updated', 'Using your current GPS position', 'success'); }
    catch (error: any) { notify('Could not get your location', error.message, 'warning'); }
    finally { setLocationBusy(false); }
  };

  const offline = () => {
    useOfflineRoute(); setSelected(OFFLINE_ROUTE.destination); setQuery(OFFLINE_ROUTE.destination.name); setResults([]);
  };

  const cancelRoute = () => { setRoute(null); setSelected(null); setQuery(''); setWeather(null); searchInput.current?.focus(); };
  const isFavorite = (place: Place) => favorites.some(f => f.id === place.id || (f.name === place.name && f.address === place.address));
  const filteredOffline = query.trim().length >= 2 ? [...QUICK_PLACES, ...POPULAR_PLACES, ...favorites].filter((p, index, all) => all.findIndex(x => x.id === p.id) === index && `${p.name} ${p.address}`.toLowerCase().includes(query.toLowerCase())) : [];

  return <div className="search-screen">
    <ScreenHeader title="Search" onBack={() => setTab('home')} action={<button className="icon-button" onClick={offline} aria-label="Open offline ride" title="Open cached offline ride"><RouteIcon size={21} /></button>} />
    <div className="search-layout">
      <div className="search-column">
        <button className="origin-selector" onClick={useLocation}><span className="origin-dot" /><span><small>STARTING FROM</small><strong>{origin.name}</strong><em>{origin.address}</em></span>{locationBusy ? <LoaderCircle className="spin" size={19} /> : <LocateFixed size={19} />}</button>
        <div className="destination-search"><Search size={22} /><input ref={searchInput} value={query} onChange={e => { setQuery(e.target.value); if (selected && e.target.value !== selected.name) { setSelected(null); setRoute(null); } }} placeholder="Search in India" aria-label="Search destination" autoComplete="off" />{searching ? <LoaderCircle size={20} className="spin" /> : query ? <button onClick={() => { setQuery(''); setSelected(null); setRoute(null); searchInput.current?.focus(); }} aria-label="Clear search"><X size={19} /></button> : <span className="search-key mono">INDIA</span>}</div>

        <AnimatePresence mode="wait">
          {(results.length > 0 || searchError || filteredOffline.length > 0 || (!searching && query.trim().length >= 2 && !selected)) && !hasRoute && <motion.div className="search-results" key="results" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            {searchError && <div className="search-error"><CircleAlert size={16} /><span>{searchError}. Showing matching saved places.</span></div>}
            {(results.length ? results : filteredOffline).map((place, index) => <motion.button key={place.id} onClick={() => selectPlace(place)} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * .035 }}><MapPin size={18} /><span><strong>{place.name}</strong><small>{place.address}</small></span><span className="result-source">{results.length ? 'INDIA' : 'SAVED'}</span><ChevronRight size={16} /></motion.button>)}
            {!searching && !results.length && !filteredOffline.length && !searchError && <p className="empty-search">No places found in India. Try another city or address.</p>}
          </motion.div>}
        </AnimatePresence>

        {selected && !route && <div className="route-request-state">{planning ? <><LoaderCircle className="spin" size={23} /><span><strong>Calculating {settings.routePreference} motorcycle route</strong><small>{origin.name} → {selected.name} · avoidance preferences applied</small></span></> : <><CircleAlert size={23} /><span><strong>Route not calculated</strong><small>{routeError || 'Try the request again or use the cached ride.'}</small></span><div><button onClick={() => plan(selected)}>Retry</button><button onClick={offline}>Offline ride</button><button onClick={cancelRoute}>Cancel</button></div></>}</div>}

        {!hasRoute && !selected && !results.length && !filteredOffline.length && <>
          <div className="place-shortcuts">{favorites.filter(f => f.kind === 'home' || f.kind === 'work').slice(0, 2).map(place => <button key={place.id} onClick={() => selectPlace(place)}><span>{place.kind === 'home' ? <Home size={20} /> : <Briefcase size={20} />}</span><div><strong>{place.name}</strong><small>{place.address}</small></div><ArrowRight size={16} /></button>)}</div>
          <section className="place-section"><div className="section-title"><div><p className="eyebrow">RECENT SEARCHES</p><h2>Recent</h2></div><Clock3 size={17} /></div>{recentPlaces.length ? <div className="place-list">{recentPlaces.slice(0, 5).map(place => <div className="place-row" key={place.id}><button className="place-select" onClick={() => selectPlace(place)}><span className="place-icon"><MapPin size={17} /></span><span><strong>{place.name}</strong><small>{place.address}</small></span></button><button className={isFavorite(place) ? 'favorite-button active' : 'favorite-button'} onClick={() => toggleFavorite(place)} aria-label={`Favorite ${place.name}`}><Star size={17} fill={isFavorite(place) ? 'currentColor' : 'none'} /></button></div>)}</div> : <div className="compact-empty-state"><Clock3 size={20} /><span>No recent searches yet</span></div>}</section>
          <section className="place-section"><div className="section-title"><div><p className="eyebrow">SAVED PLACES</p><h2>Favorites</h2></div><Bookmark size={17} /></div>{favorites.some(f => f.kind === 'favorite') ? <div className="place-list">{favorites.filter(f => f.kind === 'favorite').map(place => <div className="place-row" key={place.id}><button className="place-select" onClick={() => selectPlace(place)}><span className="place-icon"><Heart size={17} /></span><span><strong>{place.name}</strong><small>{place.address}</small></span></button><button className="favorite-button active" onClick={() => toggleFavorite(place)} aria-label={`Remove ${place.name} from favorites`}><Star size={17} fill="currentColor" /></button></div>)}</div> : <div className="compact-empty-state"><Heart size={20} /><span>No favorite places yet</span></div>}</section>
          <section className="place-section popular-section"><div className="section-title"><div><p className="eyebrow">POPULAR IN INDIA</p><h2>Popular destinations</h2></div><MapPin size={17} /></div><div className="popular-places-grid">{POPULAR_PLACES.map(place => <button key={place.id} onClick={() => selectPlace(place)}><strong>{place.name}</strong><small>{place.address.split(',')[0]}</small><ArrowRight size={14} /></button>)}</div></section>
          <button className="offline-route-card" onClick={offline}><span className="offline-icon"><RouteIcon size={23} /></span><span><small>AVAILABLE OFFLINE</small><strong>Cached MG Road ride</strong><em>4.38 km · Bengaluru</em></span><ChevronRight size={18} /></button>
        </>}
      </div>

      <AnimatePresence>
        {hasRoute && <motion.section className="route-planner" key={route.id} initial={{ opacity: 0, y: 24, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20 }} transition={{ type: 'spring', stiffness: 340, damping: 32 }}>
          {planning && <div className="planning-overlay"><LoaderCircle className="spin" size={20} /><span>Recalculating motorcycle route…</span></div>}
          <RoutePlot route={route} livePosition={origin.coordinate} />
          <div className="route-destination-header"><div><p className="eyebrow">ROUTE OVERVIEW · {route.provider.toUpperCase()}</p><h2>{route.destination.name}</h2><p>{route.destination.address}</p></div><button className={isFavorite(route.destination) ? 'favorite-button active' : 'favorite-button'} onClick={() => toggleFavorite(route.destination)} aria-label="Toggle destination favorite"><Star size={20} fill={isFavorite(route.destination) ? 'currentColor' : 'none'} /></button></div>
          <div className="route-primary-stats"><div><strong>{formatDistance(route.distance, settings.units, true)}</strong><span>DISTANCE</span></div><div><strong>{formatDuration(route.duration)}</strong><span>RIDE TIME</span></div><div><strong>{new Date(Date.now() + route.duration * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong><span>ARRIVAL</span></div></div>
          {routeError && <div className="route-error"><CircleAlert size={17} /><span>{routeError}</span></div>}
          <div className="next-maneuver"><DirectionArrow direction={route.steps[1]?.direction || 'straight'} size={29} /><span><small>FIRST MANEUVER</small><strong>{route.steps[1]?.instruction || route.steps[0]?.instruction}</strong></span>{route.steps[1]?.lanes?.length ? <LaneGuidance lanes={route.steps[1].lanes} /> : null}</div>
          <div className="route-options"><div className="option-block"><label>ROUTE PRIORITY</label><Segmented label="Route priority" value={settings.routePreference} onChange={value => updateRouteOption({ routePreference: value })} options={[{ value: 'fastest', label: 'Fastest' }, { value: 'shortest', label: 'Shortest' }]} /></div><div className="setting-row"><div><h3>Avoid highways</h3><p>Prefer roads without motorways</p></div><Toggle label="Avoid highways" checked={settings.avoidHighways} onChange={value => updateRouteOption({ avoidHighways: value })} /></div><div className="setting-row"><div><h3>Avoid tolls</h3><p>Prefer toll-free roads</p></div><Toggle label="Avoid tolls" checked={settings.avoidTolls} onChange={value => updateRouteOption({ avoidTolls: value })} /></div></div>
          <div className="weather-strip"><CloudSun size={22} />{weatherLoading ? <span>Checking destination weather…</span> : weather ? <><span><strong>{Math.round(weather.temperature)}° · {weatherLabel(weather.weatherCode)}</strong><small><Wind size={11} />{Math.round(weather.windSpeed)} km/h at destination</small></span><span className="daylight"><Sun size={13} /><span>{new Date(weather.sunrise).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} — {new Date(weather.sunset).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></span></> : <span><strong>Weather unavailable</strong><small>Navigation is unaffected</small></span>}</div>
          <div className="start-actions"><button className="primary-button" disabled={starting || planning || !!routeError} onClick={() => begin('GPS')}><Navigation size={18} fill="currentColor" />{starting ? 'Getting GPS fix…' : 'Start with GPS'}<ArrowRight size={17} /></button><button className="secondary-button" disabled={starting || planning || !!routeError} onClick={() => begin('Preview')}><Play size={17} />Preview · 6×</button></div>
          <div className="ride-gesture-note"><Sparkles size={14} /><span>While riding, swipe for stats, compass and display controls. Page 1 has no buttons or map.</span></div>
          <div className="planner-footer"><span className={device.connection === 'connected' ? 'connected-text' : ''}>{device.connection === 'connected' ? <Check size={13} /> : <CircleAlert size={13} />}{device.connection === 'connected' ? `${device.name} ready` : 'Phone-only navigation · display not connected'}</span><div>{routeError && <button onClick={() => plan(selected)}>Retry</button>}<button onClick={cancelRoute}>Cancel route</button></div></div>
        </motion.section>}
      </AnimatePresence>
    </div>

  </div>;
}
