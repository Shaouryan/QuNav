import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useMemo, useRef } from 'react';
import { bearingBetween, formatDistance, nearestRoutePosition, positionAlongRoute, routeDistances } from '../lib/navigation';
import type { Coordinate, Direction, LiveStats, NavState, Route, Settings } from '../types';

type Props = { route: Route; nav: NavState; stats: LiveStats; position: Coordinate; units: Settings['units'] };
type Point = { x: number; y: number };

const WIDTH = 128;
const HEIGHT = 160;
const RIDER_Y = 91;
const TRAIL_SEGMENTS = 8;
const TRAIL_METERS_PER_SEGMENT = 14;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const radians = (degrees: number) => degrees * Math.PI / 180;
const angleDelta = (from: number, to: number) => ((to - from + 540) % 360) - 180;

function smoothPath(points: Point[]): string {
  if (points.length < 2) return '';
  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const point = points[i], next = points[i + 1];
    path += ` Q ${point.x.toFixed(2)} ${point.y.toFixed(2)} ${((point.x + next.x) / 2).toFixed(2)} ${((point.y + next.y) / 2).toFixed(2)}`;
  }
  const last = points[points.length - 1];
  return `${path} T ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
}

/**
 * Perspective ground-plane projection. Nearby road retains its width and curves;
 * distant sections compress toward a horizon, producing a calm rider-camera view.
 */
function projectRoad(route: Route, progress: number, viewHeading: number, turnDistance: number) {
  const distances = routeDistances(route.coordinates);
  const total = distances[distances.length - 1] || route.distance;
  const center = positionAlongRoute(route, progress);
  const heading = radians(viewHeading);
  const cos = Math.cos(heading), sin = Math.sin(heading);
  const latitude = radians(center.lat);
  const perspective = clamp(.0085 + Math.min(turnDistance, 500) / 50000, .0085, .0185);

  const project = (sampleProgress: number): Point => {
    const sample = positionAlongRoute(route, sampleProgress);
    const east = (sample.lng - center.lng) * 111320 * Math.cos(latitude);
    const north = (sample.lat - center.lat) * 110540;
    const lateral = east * cos - north * sin;
    const forward = east * sin + north * cos;
    const depth = forward >= 0 ? 1 + forward * perspective : 1 - forward * .0035;
    const cameraScale = .94 / Math.max(.45, depth);
    return { x: WIDTH / 2 + lateral * cameraScale, y: RIDER_Y - forward * cameraScale };
  };

  const ahead: Point[] = [{ x: WIDTH / 2, y: RIDER_Y }];
  const aheadEnd = Math.min(total, progress + 520);
  const aheadSamples = 38;
  for (let i = 1; i <= aheadSamples; i++) ahead.push(project(progress + (aheadEnd - progress) * i / aheadSamples));

  // Extend beyond the visible horizon without an abrupt line cap.
  if (ahead.length > 2) {
    const last = ahead[ahead.length - 1], previous = ahead[ahead.length - 2];
    const dx = last.x - previous.x, dy = last.y - previous.y, length = Math.hypot(dx, dy) || 1;
    ahead.push({ x: last.x + dx / length * 40, y: last.y + dy / length * 40 });
  }

  // Independent behind-rider bands let each passed section darken and blur by age.
  const passed: string[] = [];
  for (let band = 0; band < TRAIL_SEGMENTS; band++) {
    const near = Math.max(0, progress - band * TRAIL_METERS_PER_SEGMENT);
    const far = Math.max(0, progress - (band + 1) * TRAIL_METERS_PER_SEGMENT);
    const points: Point[] = [];
    for (let sample = 0; sample <= 4; sample++) points.push(project(far + (near - far) * sample / 4));
    passed.push(smoothPath(points));
  }
  return { ahead: smoothPath(ahead), passed };
}

export default function NavigationDisplay({ route, nav, stats, position, units }: Props) {
  const aheadRef = useRef<SVGPathElement>(null);
  const passedRefs = useRef<(SVGPathElement | null)[]>([]);
  const cursorRef = useRef<SVGGElement>(null);
  const target = useRef({ progress: 0, heading: 0, turnDistance: nav.distanceToNext });
  const renderState = useRef({ progress: 0, heading: 0, turnDistance: nav.distanceToNext, initialized: false });
  const reduced = useReducedMotion();
  const totalGeometry = useMemo(() => {
    const values = routeDistances(route.coordinates);
    return values[values.length - 1] || route.distance;
  }, [route]);

  useEffect(() => {
    const nearest = nearestRoutePosition(route, position);
    const routeProgress = nearest.distance < 90 ? nearest.progress : nav.progress * totalGeometry;
    const here = positionAlongRoute(route, routeProgress);
    const ahead = positionAlongRoute(route, Math.min(totalGeometry, routeProgress + 8));
    const measuredHeading = bearingBetween(here, ahead);
    target.current = {
      progress: routeProgress,
      heading: Number.isFinite(stats.heading) ? stats.heading! : measuredHeading,
      turnDistance: nav.distanceToNext,
    };
    if (!renderState.current.initialized) {
      renderState.current = { progress: routeProgress, heading: target.current.heading, turnDistance: nav.distanceToNext, initialized: true };
    }
  }, [route, position, nav.progress, nav.distanceToNext, stats.heading, totalGeometry]);

  useEffect(() => {
    let frame = 0;
    let previous = performance.now();
    const render = (now: number) => {
      const dt = Math.min(.05, (now - previous) / 1000);
      previous = now;
      const state = renderState.current;
      const prediction = reduced ? 0 : Math.max(0, stats.speed) / 3.6 * .08;
      const desiredProgress = Math.min(totalGeometry, target.current.progress + prediction);
      const positionEase = reduced ? 1 : 1 - Math.exp(-dt / .1);
      const headingEase = reduced ? 1 : 1 - Math.exp(-dt / .18);
      state.progress += (desiredProgress - state.progress) * positionEase;
      state.heading = (state.heading + angleDelta(state.heading, target.current.heading) * headingEase + 360) % 360;
      state.turnDistance += (target.current.turnDistance - state.turnDistance) * positionEase;
      const road = projectRoad(route, state.progress, state.heading, state.turnDistance);
      if (aheadRef.current) aheadRef.current.setAttribute('d', road.ahead);
      road.passed.forEach((path, index) => passedRefs.current[index]?.setAttribute('d', path));
      if (cursorRef.current) {
        const relativeRotation = angleDelta(state.heading, target.current.heading);
        cursorRef.current.setAttribute('transform', `rotate(${relativeRotation.toFixed(2)} 64 ${RIDER_Y})`);
      }
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [route, totalGeometry, stats.speed, reduced]);

  const distance = formatDistance(nav.distanceToNext, units);
  const [number, unit] = distance.split(' ');
  const arrowOpacity = nav.distanceToNext > 600 ? 0 : nav.distanceToNext > 150 ? .82 : 1;
  const arrowScale = nav.distanceToNext > 600 ? .88 : nav.distanceToNext > 400 ? .94 : 1;
  const pulse = nav.distanceToNext <= 30 && nav.distanceToNext > 0;
  const trailColors = ['#C8C8C8', '#999999', '#707070', '#4A4A4A', '#292929', '#151515', '#070707', '#000000'];
  const trailOpacity = [.78, .65, .52, .4, .29, .18, .09, 0];

  return (
    <div className="tft-navigation" aria-label={`${nav.direction}, ${distance}`}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Perspective view of the upcoming road">
        <defs>
          {Array.from({ length: TRAIL_SEGMENTS }, (_, index) => (
            <filter key={index} id={`tft-passed-blur-${index}`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation={(.12 + index * .22).toFixed(2)} />
            </filter>
          ))}
        </defs>

        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduced ? 0 : .3, duration: .5 }}>
          {Array.from({ length: TRAIL_SEGMENTS }, (_, index) => (
            <path
              key={index}
              ref={element => { passedRefs.current[index] = element; }}
              fill="none"
              stroke={trailColors[index]}
              strokeOpacity={trailOpacity[index]}
              strokeWidth="1.45"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={`url(#tft-passed-blur-${index})`}
            />
          ))}
        </motion.g>

        <path
          key={route.id}
          ref={aheadRef}
          className="tft-road"
          pathLength="1"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <motion.g ref={cursorRef} className="tft-rider" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduced ? 0 : .5, duration: .18 }}>
          <polygon points={`64,${RIDER_Y - 5} 60.2,${RIDER_Y + 4.5} 67.8,${RIDER_Y + 4.5}`} fill="#00D8FF" />
        </motion.g>

        <motion.g
          key={`${route.id}-${nav.stepIndex}`}
          className={pulse ? 'tft-turn tft-turn-pulse' : 'tft-turn'}
          initial={{ opacity: 0 }}
          animate={{ opacity: arrowOpacity, scale: arrowScale }}
          transition={{ opacity: { duration: .25 }, scale: { duration: .2 } }}
          style={{ transformOrigin: '23px 135px' }}
        >
          <TurnGlyph direction={nav.direction} />
        </motion.g>

        <AnimatePresence mode="wait" initial={false}>
          <motion.text key={distance} className="tft-distance" x="43" y="141" fill="#FFFFFF" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .15 }}>
            <tspan className="tft-distance-number" fontSize={number.length > 4 ? 11.5 : 13} fontWeight="550">{number}</tspan>
            <tspan className="tft-distance-unit" dx="2.5" fontSize="8" fontWeight="500">{unit}</tspan>
          </motion.text>
        </AnimatePresence>
      </svg>
    </div>
  );
}

function TurnGlyph({ direction }: { direction: Direction }) {
  const common = { fill: 'none', stroke: '#FFFFFF', strokeWidth: 1.35, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <g transform="translate(13 125)" {...common}>
      {(direction === 'left' || direction === 'sharp-left') && <path d="M15 18 H7 Q3 18 3 14 V5 M3 5 L.5 9 M3 5 L5.5 9" />}
      {(direction === 'right' || direction === 'sharp-right') && <path d="M3 18 H11 Q15 18 15 14 V5 M15 5 L12.5 9 M15 5 L17.5 9" />}
      {direction === 'slight-left' && <path d="M15 18 H9 Q4 18 5 12 L7 4 M7 4 L4 7 M7 4 L8 8" />}
      {direction === 'slight-right' && <path d="M3 18 H9 Q14 18 13 12 L11 4 M11 4 L8 7 M11 4 L14 7" />}
      {direction === 'uturn' && <path d="M14 18 V9 Q14 3 9 3 Q4 3 4 9 V13 M4 13 L1.5 10 M4 13 L6.5 10" />}
      {direction === 'roundabout' && <><circle cx="9" cy="9" r="5.5" /><path d="M9 18 V14 M9 3.5 L6.5 5.5 M9 3.5 L11 6" /></>}
      {direction === 'merge' && <path d="M3 18 V11 Q3 8 9 8 M15 18 V11 Q15 8 9 8 M9 15 V3 M9 3 L6.5 6 M9 3 L11.5 6" />}
      {direction === 'arrive' && <><circle cx="9" cy="10" r="5" /><path d="M9 18 V15" /></>}
      {(direction === 'straight' || direction === 'depart') && <path d="M9 18 V4 M9 4 L5.5 8 M9 4 L12.5 8" />}
    </g>
  );
}
