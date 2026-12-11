import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownToLine, ArrowRight, Battery, CalendarDays, ChevronRight, Clock3, Download, FileJson, MapPin, Route, Share2, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Modal, RoutePlot, ScreenHeader, Segmented, Stat } from '../components/ui';
import { downloadFile, rideToGpx } from '../lib/storage';
import { formatDistance, formatDuration, formatSpeed } from '../lib/navigation';
import { useNavPod } from '../state/NavPodContext';
import type { Ride } from '../types';

export default function HistoryScreen() {
  const { rides, settings, deleteRide, clearRides, notify } = useNavPod();
  const [filter, setFilter] = useState<'all' | 'GPS' | 'Preview'>('all');
  const [selected, setSelected] = useState<Ride | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const filtered = useMemo(() => rides.filter(ride => filter === 'all' || ride.mode === filter).sort((a, b) => b.startedAt - a.startedAt), [rides, filter]);
  const totals = useMemo(() => ({ distance: rides.reduce((sum, ride) => sum + ride.distance, 0), duration: rides.reduce((sum, ride) => sum + ride.duration, 0), maximum: rides.reduce((max, ride) => Math.max(max, ride.maximumSpeed), 0) }), [rides]);
  const chartRides = [...rides].sort((a, b) => a.startedAt - b.startedAt).slice(-8);
  const chartMax = Math.max(1, ...chartRides.map(ride => ride.distance));

  const exportAll = () => {
    downloadFile(`navpod-rides-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'NavPod', version: 1, exportedAt: new Date().toISOString(), rides }, null, 2), 'application/json');
    notify('Ride archive exported', `${rides.length} rides · JSON`, 'success');
  };

  const shareRide = async (ride: Ride) => {
    const text = `${ride.name}\n${formatDistance(ride.distance, settings.units, true)} · ${formatDuration(ride.duration)} · avg ${formatSpeed(ride.averageSpeed, settings.units)} ${settings.units === 'metric' ? 'km/h' : 'mph'}\nRecorded with NavPod on ${new Date(ride.startedAt).toLocaleDateString()}.`;
    try {
      if (navigator.share) await navigator.share({ title: ride.name, text });
      else { await navigator.clipboard.writeText(text); notify('Ride summary copied', 'Ready to paste into a message', 'success'); }
    } catch (error: any) { if (error.name !== 'AbortError') notify('Could not share ride', error.message, 'warning'); }
  };

  return <div className="history-screen">
    <ScreenHeader title="Ride history" action={<button className="icon-button" onClick={exportAll} disabled={!rides.length} aria-label="Export all rides" title="Export all rides as JSON"><ArrowDownToLine size={20} /></button>} />
    <section className="history-overview panel">
      <div className="history-total"><p className="eyebrow">ALL-TIME DISTANCE</p><strong>{formatDistance(totals.distance, settings.units, true)}</strong><span>{rides.length} rides recorded</span></div>
      <div className="history-chart" aria-label="Distance of recent rides"><div className="chart-grid"><i /><i /><i /></div>{chartRides.map((ride, index) => <motion.div className="chart-column" key={ride.id} initial={{ height: 0 }} animate={{ height: `${Math.max(5, ride.distance / chartMax * 100)}%` }} transition={{ delay: index * .06, type: 'spring', stiffness: 120, damping: 20 }} title={`${ride.name}: ${formatDistance(ride.distance, settings.units, true)}`}><span /><small>{new Date(ride.startedAt).toLocaleDateString([], { weekday: 'narrow' })}</small></motion.div>)}</div>
      <div className="history-mini-stats"><Stat label="Time riding" value={formatDuration(totals.duration)} /><Stat label="Fastest peak" value={formatSpeed(totals.maximum, settings.units)} unit={settings.units === 'metric' ? 'km/h' : 'mph'} /></div>
    </section>
    <div className="history-toolbar"><Segmented label="Ride filter" value={filter} onChange={setFilter} options={[{ value: 'all', label: `All · ${rides.length}` }, { value: 'GPS', label: 'GPS' }, { value: 'Preview', label: 'Previews' }]} />{rides.length > 0 && <button className="text-button muted" onClick={() => setConfirmClear(true)}>Clear history</button>}</div>
    <section className="history-list"><AnimatePresence initial={false}>{filtered.map((ride, index) => <motion.button layout className="history-ride" key={ride.id} onClick={() => setSelected(ride)} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ delay: Math.min(index * .035, .25) }}><div className="history-date"><strong>{new Date(ride.startedAt).getDate()}</strong><span>{new Date(ride.startedAt).toLocaleDateString([], { month: 'short' }).toUpperCase()}</span></div><div className="history-ride-main"><span className={ride.mode === 'Preview' ? 'mode-chip preview' : 'mode-chip'}>{ride.mode === 'Preview' ? 'PREVIEW' : 'GPS RIDE'}</span><h2>{ride.name}</h2><p><MapPin size={12} />{ride.destination}<i />{new Date(ride.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p></div><div className="history-ride-metrics"><strong>{formatDistance(ride.distance, settings.units, true)}</strong><span>{formatDuration(ride.duration)}</span></div><ChevronRight size={18} /></motion.button>)}</AnimatePresence></section>
    {!filtered.length && <div className="empty-state"><Route size={30} /><h2>{rides.length ? 'No rides in this filter' : 'No rides yet'}</h2><p>{rides.length ? 'Choose another filter to see saved rides.' : 'Plan a destination and start GPS navigation or a route preview.'}</p></div>}

    <Modal open={!!selected} onClose={() => { setSelected(null); setConfirmDelete(false); }} title={selected?.name || 'Ride summary'} wide>
      {selected && <div className="ride-detail"><div className="ride-detail-meta"><span className={selected.mode === 'Preview' ? 'mode-chip preview' : 'mode-chip'}>{selected.mode}</span><span><CalendarDays size={13} />{new Date(selected.startedAt).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span><span><Clock3 size={13} />{new Date(selected.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div><RoutePlot coordinates={selected.coordinates} /><div className="detail-stat-grid"><Stat label="Distance" value={formatDistance(selected.distance, settings.units, true)} /><Stat label="Duration" value={formatDuration(selected.duration)} /><Stat label="Average speed" value={formatSpeed(selected.averageSpeed, settings.units)} unit={settings.units === 'metric' ? 'km/h' : 'mph'} /><Stat label="Maximum speed" value={formatSpeed(selected.maximumSpeed, settings.units)} unit={settings.units === 'metric' ? 'km/h' : 'mph'} /></div><div className="detail-battery"><Battery size={17} /><span>Display battery</span><strong>{selected.batteryStart}% <ArrowRight size={13} /> {selected.batteryEnd}%</strong><small>{selected.batteryStart - selected.batteryEnd}% used</small></div><div className="export-row"><button className="secondary-button" onClick={() => { downloadFile(`${selected.name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.gpx`, rideToGpx(selected), 'application/gpx+xml'); notify('GPX exported', selected.name, 'success'); }}><Download size={16} />GPX</button><button className="secondary-button" onClick={() => { downloadFile(`${selected.name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.json`, JSON.stringify(selected, null, 2), 'application/json'); notify('JSON exported', selected.name, 'success'); }}><FileJson size={16} />JSON</button><button className="secondary-button" onClick={() => shareRide(selected)}><Share2 size={16} />Share</button></div>{confirmDelete ? <div className="inline-confirm"><span>Delete this ride permanently?</span><button onClick={() => setConfirmDelete(false)}>Keep</button><button className="confirm-danger" onClick={() => { deleteRide(selected.id); setSelected(null); }}>Delete</button></div> : <button className="delete-ride" onClick={() => setConfirmDelete(true)}><Trash2 size={14} />Delete ride</button>}</div>}
    </Modal>
    <Modal open={confirmClear} onClose={() => setConfirmClear(false)} title="Clear ride history?"><p className="modal-intro">This permanently removes all {rides.length} saved rides from this browser. Device settings, favorites and routes are not affected.</p><div className="modal-actions"><button className="secondary-button" onClick={() => setConfirmClear(false)}>Cancel</button><button className="danger-button" onClick={() => { clearRides(); setConfirmClear(false); }}><Trash2 size={16} />Clear all</button></div></Modal>
  </div>;
}
