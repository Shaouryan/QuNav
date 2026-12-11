import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownLeft, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUp, ArrowUpLeft, ArrowUpRight, Check, ChevronLeft, CircleDot, Flag, History, Home, Merge, Navigation, Radio, RefreshCw, RotateCcw, Settings2, X, Zap } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { AppTab, Coordinate, Direction, Route, Settings, ToastMessage } from '../types';
import { cn } from '../utils/cn';

export function DirectionArrow({ direction, size = 64, className }: { direction: Direction; size?: number; className?: string }) {
  const props = { size, strokeWidth: 1.7, className, 'aria-hidden': true };
  if (direction === 'left') return <ArrowLeft {...props} />;
  if (direction === 'right') return <ArrowRight {...props} />;
  if (direction === 'slight-left') return <ArrowUpLeft {...props} />;
  if (direction === 'slight-right') return <ArrowUpRight {...props} />;
  if (direction === 'sharp-left') return <ArrowDownLeft {...props} style={{ transform: 'rotate(45deg)' }} />;
  if (direction === 'sharp-right') return <ArrowDownRight {...props} style={{ transform: 'rotate(-45deg)' }} />;
  if (direction === 'uturn') return <RotateCcw {...props} />;
  if (direction === 'merge') return <Merge {...props} />;
  if (direction === 'roundabout') return <RefreshCw {...props} />;
  if (direction === 'arrive') return <Flag {...props} />;
  return <ArrowUp {...props} />;
}

export function LaneGuidance({ lanes }: { lanes: { directions: string[]; active: boolean }[] }) {
  const directionFor = (value: string): Direction => value.includes('slight left') ? 'slight-left' : value.includes('slight right') ? 'slight-right' : value.includes('sharp left') ? 'sharp-left' : value.includes('sharp right') ? 'sharp-right' : value === 'left' ? 'left' : value === 'right' ? 'right' : value.includes('uturn') ? 'uturn' : 'straight';
  return <span className="lane-guidance" aria-label="Lane guidance">{lanes.map((lane, index) => <span key={index} className={lane.active ? 'active' : ''}><DirectionArrow direction={directionFor(lane.directions[0] || 'straight')} size={17} /></span>)}</span>;
}

export function BatteryGlyph({ level, size = 'md', charging = false }: { level: number; size?: 'sm' | 'md' | 'lg'; charging?: boolean }) {
  const color = level <= 5 ? '#EF4444' : level <= 20 ? '#F59E0B' : charging ? '#22C55E' : 'currentColor';
  return <span className={cn('battery-glyph', `battery-${size}`, charging && 'is-charging')} style={{ color }} aria-label={`${level}% battery${charging ? ', charging' : ''}`}><span className="battery-cap" /><span className="battery-body"><motion.span initial={false} animate={{ width: `${Math.max(2, level)}%` }} transition={{ duration: .35 }} style={{ background: color }} /></span>{charging && <Zap className="charging-bolt" size={size === 'lg' ? 13 : 9} fill="currentColor" />}</span>;
}

export function SignalGlyph({ rssi }: { rssi: number | null }) {
  const strength = rssi === null ? 0 : rssi > -55 ? 4 : rssi > -67 ? 3 : rssi > -78 ? 2 : 1;
  return <span className="signal-glyph" aria-label={rssi === null ? 'Signal unavailable' : `${rssi} dBm`}>{[1, 2, 3, 4].map(n => <i key={n} className={n <= strength ? 'active' : ''} style={{ height: 4 + n * 3 }} />)}</span>;
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cn('toggle', checked && 'toggle-on')}><motion.span layout transition={{ type: 'spring', stiffness: 550, damping: 34 }} /></button>;
}

export function RangeControl({ label, value, onChange, min = 0, max = 100, step = 1, suffix = '%' }: { label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  return <label className="range-control"><span><span>{label}</span><strong>{value}{suffix}</strong></span><input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} style={{ '--range': `${(value - min) / (max - min) * 100}%` } as CSSProperties} /></label>;
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  return <div className="segmented" role="group" aria-label={label}>{options.map(option => <button type="button" key={String(option.value)} onClick={() => onChange(option.value)} className={cn(value === option.value && 'selected')}>{value === option.value && <motion.span layoutId={`${label}-segment`} className="segment-active" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}<span>{option.label}</span></button>)}</div>;
}

export function ScreenHeader({ eyebrow, title, action, onBack }: { eyebrow?: string; title: string; action?: ReactNode; onBack?: () => void }) {
  return <header className="screen-header"><div className="flex items-center gap-3 min-w-0">{onBack && <button className="icon-button" onClick={onBack} aria-label="Back"><ChevronLeft size={22} /></button>}<div className="min-w-0">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1></div></div>{action}</header>;
}

const tabs: { id: AppTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home }, { id: 'rides', label: 'History', icon: History },
  { id: 'device', label: 'Device', icon: Navigation }, { id: 'settings', label: 'Settings', icon: Settings2 },
];

export function BottomNav({ tab, onChange }: { tab: AppTab; onChange: (tab: AppTab) => void }) {
  return <nav className="bottom-nav" aria-label="Primary navigation">{tabs.map(item => { const Icon = item.icon; const active = tab === item.id; return <button key={item.id} onClick={() => onChange(item.id)} className={cn(active && 'active')} aria-current={active ? 'page' : undefined}>{active && <motion.span layoutId="nav-active" className="nav-active" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}<Icon size={20} strokeWidth={active ? 2.2 : 1.7} /><span>{item.label}</span></button>; })}</nav>;
}

export function DevicePuck({ direction = 'straight', battery, brightness = 80, connected, compact = false, charging = false }: { direction?: Direction; battery: number; brightness?: number; connected: boolean; compact?: boolean; charging?: boolean }) {
  return <div className={cn('device-puck', compact && 'device-puck-compact')} style={{ '--display-brightness': Math.max(.25, brightness / 100) } as CSSProperties}>
    <div className="puck-rim"><div className="puck-screen"><div className="puck-status"><span className={cn('puck-dot', connected && 'connected')} /><span>{connected ? 'LINK' : 'READY'}</span><BatteryGlyph level={battery} size="sm" charging={charging} /></div><DirectionArrow direction={direction} size={compact ? 52 : 82} /><span className="puck-brand">NAVPOD</span></div></div><span className="puck-button" />
  </div>;
}

function project(coordinates: Coordinate[], width: number, height: number, padding = 24) {
  if (!coordinates.length) return [];
  const lats = coordinates.map(c => c.lat), lngs = coordinates.map(c => c.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const latSpan = Math.max(.00001, maxLat - minLat), lngSpan = Math.max(.00001, maxLng - minLng);
  const scale = Math.min((width - padding * 2) / lngSpan, (height - padding * 2) / latSpan);
  const usedW = lngSpan * scale, usedH = latSpan * scale;
  return coordinates.map(c => ({ x: padding + (c.lng - minLng) * scale + (width - padding * 2 - usedW) / 2, y: height - padding - (c.lat - minLat) * scale - (height - padding * 2 - usedH) / 2 }));
}

export function RoutePlot({ route, coordinates, className, livePosition }: { route?: Route | null; coordinates?: Coordinate[]; className?: string; livePosition?: Coordinate }) {
  const baseCoordinates = coordinates?.length ? coordinates : route?.coordinates || [];
  const projected = project(livePosition ? [...baseCoordinates, livePosition] : baseCoordinates, 520, 300, 36);
  const points = projected.slice(0, baseCoordinates.length);
  const path = points.map((p, i) => `${i ? 'L' : 'M'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const live = livePosition ? projected[projected.length - 1] : undefined;
  return <div className={cn('route-plot', className)}><svg viewBox="0 0 520 300" role="img" aria-label="Route geometry preview"><defs><pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M 34 0 L 0 0 0 34" fill="none" stroke="currentColor" strokeWidth=".5" /></pattern></defs><rect width="520" height="300" fill="url(#grid)" className="route-grid" />{path && <><motion.path d={path} fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" className="route-halo" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: .8, ease: 'easeOut' }} /><motion.path d={path} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="route-line" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: .9, ease: 'easeOut' }} /></>}{points.length > 1 && <><circle cx={points[0].x} cy={points[0].y} r="7" className="route-start" /><circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="9" className="route-destination" /><circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="3" className="route-destination-core" /></>}{live && <motion.circle cx={live.x} cy={live.y} r="8" className="route-live" initial={{ scale: 0 }} animate={{ scale: 1 }} />}</svg><span className="plot-label">ROUTE OVERVIEW</span></div>;
}

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  return <AnimatePresence>{open && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><motion.section role="dialog" aria-modal="true" aria-label={title} className={cn('modal', wide && 'modal-wide')} initial={{ opacity: 0, y: 35, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 22, scale: .98 }} transition={{ type: 'spring', stiffness: 380, damping: 34 }}><header><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button></header>{children}</motion.section></motion.div>}</AnimatePresence>;
}

export function Toasts({ toasts, dismiss }: { toasts: ToastMessage[]; dismiss: (id: number) => void }) {
  return <div className="toast-stack" aria-live="polite"><AnimatePresence initial={false}>{toasts.map(toast => <motion.button layout key={toast.id} onClick={() => dismiss(toast.id)} className={cn('toast', `toast-${toast.tone || 'default'}`)} initial={{ opacity: 0, y: -18, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 30 }}><span className="toast-icon">{toast.tone === 'success' ? <Check size={15} /> : toast.tone === 'warning' ? <CircleDot size={15} /> : <Radio size={15} />}</span><span><strong>{toast.title}</strong>{toast.detail && <small>{toast.detail}</small>}</span><X size={14} /></motion.button>)}</AnimatePresence></div>;
}

export function Brand({ small = false }: { small?: boolean }) {
  return <div className={cn('brand', small && 'brand-small')}><span className="brand-mark"><Navigation size={17} fill="currentColor" /></span><span>NAVPOD</span>{!small && <i>MOTO / C6</i>}</div>;
}

export function Stat({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return <div className="stat"><span>{label}</span><strong>{value}{unit && <small>{unit}</small>}</strong></div>;
}

export const routeOptions = (settings: Settings) => settings.routePreference;
