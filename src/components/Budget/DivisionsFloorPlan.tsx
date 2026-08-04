import { useEffect, useRef, useState } from 'react';

// ─── Types ──────────────────────────────────────────────────────────────────

interface FloorDivision {
  key: string;
  label: string;
  value: number;
}

interface Props {
  divisions: FloorDivision[];
  total: number;
  height?: number;
}

interface Rect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

type Edge = 'left' | 'right' | 'top' | 'bottom';

// ─── Constants ──────────────────────────────────────────────────────────────

const PLAN_HEIGHT = 172;

// Wall thickness is split evenly between the outer frame and each room's own
// inset, so an exterior wall (frame + one inset) and an interior wall (two
// adjacent insets) end up the exact same physical thickness.
const WALL_BORDER = 1;
const WALL_GAP = 1;

const fmt = (n: number) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);

// ─── Measure hook — tracks the container's rendered width ─────────────────

function useMeasureWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      setWidth(prev => (prev === w ? prev : w));
    };
    measure();
    let ro: ResizeObserver | undefined;
    if (window.ResizeObserver) { ro = new ResizeObserver(measure); ro.observe(el); }
    window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  return [ref, width] as const;
}

// ─── Squarified treemap (Bruls, Huizing & van Wijk) ────────────────────────
// Packs weighted items into a rectangle with no gaps, keeping cells as
// close to square as possible. Weight here is each division's € value —
// bigger budget items read as bigger rooms.

function squarify(items: { id: string; value: number }[], W: number, H: number): Rect[] {
  if (!items.length || W <= 0 || H <= 0) return [];
  const total = items.reduce((s, i) => s + i.value, 0);
  if (total <= 0) return [];
  const scale = (W * H) / total;
  const nodes = items.map(i => ({ id: i.id, area: Math.max(i.value * scale, 0.0001) }));
  const result: Rect[] = [];
  const rect = { x: 0, y: 0, w: W, h: H };
  let row: typeof nodes = [];

  const shortSide = () => Math.min(rect.w, rect.h);

  function worst(candidate: typeof nodes, side: number) {
    const sum = candidate.reduce((s, n) => s + n.area, 0);
    let max = -Infinity, min = Infinity;
    for (const n of candidate) {
      if (n.area > max) max = n.area;
      if (n.area < min) min = n.area;
    }
    const s2 = sum * sum;
    return Math.max((side * side * max) / s2, s2 / (side * side * min));
  }

  function layoutRow() {
    const side = shortSide();
    const sum = row.reduce((s, n) => s + n.area, 0);
    const thickness = sum / side;
    if (rect.w >= rect.h) {
      let oy = rect.y;
      for (const n of row) {
        const nh = n.area / thickness;
        result.push({ id: n.id, x: rect.x, y: oy, w: thickness, h: nh });
        oy += nh;
      }
      rect.x += thickness; rect.w -= thickness;
    } else {
      let ox = rect.x;
      for (const n of row) {
        const nw = n.area / thickness;
        result.push({ id: n.id, x: ox, y: rect.y, w: nw, h: thickness });
        ox += nw;
      }
      rect.y += thickness; rect.h -= thickness;
    }
  }

  const remaining = nodes.slice();
  while (remaining.length) {
    const next = remaining[0];
    const side = shortSide();
    const candidate = row.concat(next);
    if (row.length === 0 || worst(candidate, side) <= worst(row, side)) {
      row = candidate;
      remaining.shift();
    } else {
      layoutRow();
      row = [];
    }
  }
  if (row.length) layoutRow();
  return result;
}

// ─── Door geometry — a small arc where two rooms (or a room and the
// exterior wall) meet, purely decorative to sell the "floor plan" read ────

function pickDoor(r: Rect, HW: number, HH: number): Edge | null {
  if (Math.min(r.w, r.h) < 26) return null;
  const eps = 0.6;
  const internal = {
    right: r.x + r.w < HW - eps,
    bottom: r.y + r.h < HH - eps,
    left: r.x > eps,
    top: r.y > eps,
  };
  const prefer: { edge: Edge; len: number }[] = [];
  if (internal.right) prefer.push({ edge: 'right', len: r.h });
  if (internal.bottom) prefer.push({ edge: 'bottom', len: r.w });
  if (!prefer.length) {
    if (internal.left) prefer.push({ edge: 'left', len: r.h });
    if (internal.top) prefer.push({ edge: 'top', len: r.w });
  }
  if (!prefer.length) return null;
  prefer.sort((a, b) => b.len - a.len);
  return prefer[0].edge;
}

function doorGeom(edge: Edge, w: number, h: number) {
  const d = Math.max(8, Math.min(16, Math.min(w, h) * 0.4));
  const cx = w / 2, cy = h / 2;
  let A: [number, number], B: [number, number], tip: [number, number], sweep: number;
  if (edge === 'right')      { A = [w, cy - d / 2]; B = [w, cy + d / 2]; tip = [w - d, cy - d / 2]; sweep = 1; }
  else if (edge === 'left')  { A = [0, cy - d / 2]; B = [0, cy + d / 2]; tip = [d, cy - d / 2];     sweep = 0; }
  else if (edge === 'top')   { A = [cx - d / 2, 0]; B = [cx + d / 2, 0]; tip = [cx - d / 2, d];     sweep = 0; }
  else                       { A = [cx - d / 2, h]; B = [cx + d / 2, h]; tip = [cx - d / 2, h - d]; sweep = 1; }
  return { A, B, tip, d, sweep };
}

function Door({ rect, edge }: { rect: Rect; edge: Edge }) {
  const { A, B, tip, d, sweep } = doorGeom(edge, rect.w, rect.h);
  return (
    <svg
      width={rect.w} height={rect.h}
      viewBox={`0 0 ${rect.w} ${rect.h}`}
      style={{ position: 'absolute', left: rect.x, top: rect.y, overflow: 'visible', pointerEvents: 'none' }}
    >
      <line x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} stroke="var(--paper)" strokeWidth="5" strokeLinecap="butt" />
      <path d={`M ${B[0]} ${B[1]} A ${d} ${d} 0 0 ${sweep} ${tip[0]} ${tip[1]}`} fill="none" stroke="var(--ink)" strokeWidth="1" opacity="0.32" />
      <line x1={A[0]} y1={A[1]} x2={tip[0]} y2={tip[1]} stroke="var(--ink)" strokeWidth="1" opacity="0.5" />
    </svg>
  );
}

// ─── Room tile ──────────────────────────────────────────────────────────────

function Room({ rect, label, value, pct }: { rect: Rect; label: string; value: number; pct: number }) {
  const showValue = rect.h > 34 && rect.w > 44;
  const showPct = rect.h > 58 && rect.w > 84;
  return (
    <div
      style={{
        position: 'absolute',
        left: rect.x + WALL_GAP, top: rect.y + WALL_GAP,
        width: Math.max(0, rect.w - 2 * WALL_GAP), height: Math.max(0, rect.h - 2 * WALL_GAP),
        background: 'var(--paper)',
        transition: 'left .5s cubic-bezier(.22,.61,.36,1), top .5s cubic-bezier(.22,.61,.36,1), width .5s cubic-bezier(.22,.61,.36,1), height .5s cubic-bezier(.22,.61,.36,1)',
        boxSizing: 'border-box',
      }}
    >
      <div style={{
        position: 'absolute', inset: 0,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        textAlign: 'center', padding: 4, gap: 1, pointerEvents: 'none', overflow: 'hidden',
      }}>
        <div style={{
          fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 13, letterSpacing: '-0.01em',
          color: 'var(--ink)', lineHeight: 1.15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%',
        }}>
          {label}
        </div>
        {showValue && (
          <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 12, color: 'var(--clay)' }}>
            {fmt(value)}
          </div>
        )}
        {showPct && (
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--stone)', marginTop: 1, whiteSpace: 'nowrap' }}>
            {Math.round(pct)}% do total
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Floor plan ─────────────────────────────────────────────────────────────
// Reactive read of the budget: each division becomes a room sized by its
// own € subtotal relative to the others — bigger spend, bigger tile.

export default function DivisionsFloorPlan({ divisions, total, height = PLAN_HEIGHT }: Props) {
  const [containerRef, width] = useMeasureWidth();
  const items = divisions.filter(d => d.value > 0);

  // Rects are laid out in the house's content box (inside its own border),
  // matching how absolutely positioned children resolve their left/top.
  const innerW = Math.max(0, width - 2 * WALL_BORDER);
  const innerH = Math.max(0, height - 2 * WALL_BORDER);
  const rects = squarify(items.map(d => ({ id: d.key, value: d.value })), innerW, innerH);
  const rectMap: Record<string, Rect> = {};
  rects.forEach(r => { rectMap[r.id] = r; });

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height,
        background:
          'linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px)',
        backgroundSize: '16px 16px',
        backgroundPosition: '-1px -1px',
      }}
    >
      {width > 0 && items.length > 0 && (
        <div style={{
          position: 'absolute', left: 0, top: 0, width, height,
          border: `${WALL_BORDER}px solid var(--ink)`,
          background: 'var(--ink)',
          boxSizing: 'border-box',
        }}>
          {items.map(d => {
            const rect = rectMap[d.key];
            if (!rect) return null;
            const pct = total > 0 ? (d.value / total) * 100 : 0;
            return <Room key={d.key} rect={rect} label={d.label} value={d.value} pct={pct} />;
          })}
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {items.map(d => {
              const rect = rectMap[d.key];
              if (!rect) return null;
              const edge = pickDoor(rect, innerW, innerH);
              return edge ? <Door key={d.key + '-door'} rect={rect} edge={edge} /> : null;
            })}
          </div>
        </div>
      )}
    </div>
  );
}
