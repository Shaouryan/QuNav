const PREFIX = 'navpod.v1.';

export function loadStored<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(PREFIX + key);
    if (!value) return fallback;
    const parsed = JSON.parse(value);
    if (fallback && typeof fallback === 'object' && !Array.isArray(fallback) && parsed && typeof parsed === 'object') return { ...fallback, ...parsed };
    return parsed as T;
  } catch { return fallback; }
}

export function loadArray<T>(key: string, fallback: T[]): T[] {
  try {
    const value = localStorage.getItem(PREFIX + key);
    return value ? JSON.parse(value) : fallback;
  } catch { return fallback; }
}

export function store<T>(key: string, value: T) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* Storage may be disabled; app remains usable. */ }
}

export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function rideToGpx(ride: { name: string; startedAt: number; coordinates: { lat: number; lng: number }[] }) {
  const points = ride.coordinates.map(p => `    <trkpt lat="${p.lat}" lon="${p.lng}"></trkpt>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="NavPod" xmlns="http://www.topografix.com/GPX/1/1">\n  <metadata><name>${ride.name}</name><time>${new Date(ride.startedAt).toISOString()}</time></metadata>\n  <trk><name>${ride.name}</name><trkseg>\n${points}\n  </trkseg></trk>\n</gpx>`;
}
