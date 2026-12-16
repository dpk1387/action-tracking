import React, { useMemo } from 'react';
import { formatKM, money } from '@/lib/poker';
import { profileColorForName } from '@/lib/playerProfilesStore';

// Stack-after-each-hand line chart for a session (pure SVG, no chart lib).
// Props: hands (recorded session hands), unit ('chips' | 'bb'), currency.
export default function StackGraph({ hands = [], unit = 'chips', currency = '' }) {
  const { series, maxHand } = useMemo(() => {
    const byName = new Map();
    const sorted = [...hands].sort((a, b) => (a.handNumber || 0) - (b.handNumber || 0));
    sorted.forEach((h, hi) => {
      const handNo = h.handNumber || hi + 1;
      const bbVal = Number(h.bigBlind) > 0 ? Number(h.bigBlind) : 1;
      const potVal = (h.pots || []).reduce((sum, pt) => sum + (Number(pt.amount) || 0), 0);
      const winners = Array.isArray(h.winners) ? h.winners : [];
      const wonById = {};
      winners.forEach((w) => {
        const pid = typeof w === 'object' ? w.playerId : w;
        const amt = typeof w === 'object' ? (w.amount ?? potVal) : potVal;
        wonById[pid] = (wonById[pid] || 0) + (Number(amt) || 0);
      });
      (h.players || []).forEach((p) => {
        if (!p?.name) return;
        let v = null;
        if (p.endStack != null) v = Number(p.endStack);
        else if (p.initialStack != null) v = Number(p.initialStack) + (wonById[p.id] || 0) - (Number(p.totalBet) || 0);
        else if (p.stack != null) v = Number(p.stack);
        if (v == null || !Number.isFinite(v)) return;
        if (unit === 'bb') v = v / bbVal;
        if (!byName.has(p.name)) {
          const startRaw = p.initialStack != null ? Number(p.initialStack) : v;
          byName.set(p.name, { startY: unit === 'bb' ? startRaw / bbVal : startRaw, pts: [] });
        }
        byName.get(p.name).pts.push({ x: handNo, y: v });
      });
    });
    const named = Array.from(byName.entries())
      .map(([name, v]) => ({ name, pts: v.pts, startY: v.startY }))
      .filter((s) => s.pts.length > 0)
      .sort((a, b) => a.pts.length - b.pts.length || a.name.localeCompare(b.name));
    return { series: named, maxHand: sorted.reduce((m, h, i) => Math.max(m, h.handNumber || i + 1), 0) };
  }, [hands, unit]);

  if (!series.length || maxHand < 1) return null;

  const W = 720;
  const H = 260;
  const PAD = { l: 64, r: 12, t: 14, b: 26 };
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const allY = series.flatMap((s) => s.pts.map((p) => p.y));
  let minY = Math.min(0, ...allY);
  let maxY = Math.max(...allY);
  if (maxY - minY < 1) { maxY += 1; minY -= 1; }
  const yPad = (maxY - minY) * 0.08;
  minY -= yPad;
  maxY += yPad;
  const X = (x) => PAD.l + (maxHand <= 1 ? iw / 2 : ((x - 1) / Math.max(1, maxHand - 1)) * iw);
  const Y = (y) => PAD.t + ih - ((y - minY) / (maxY - minY)) * ih;
  const fmtY = (v) => (unit === 'bb' ? `${formatKM(Math.round(v * 10) / 10)} BB` : formatKM(Math.round(v)));
  const gridVals = [0, 0.25, 0.5, 0.75, 1].map((f) => minY + (maxY - minY) * f);

  return (
    <div className="rounded-xl border border-slate-700 bg-[#15181d] p-4">
      <div className="text-sm font-semibold mb-1">Stack graph</div>
      <div className="text-[11px] text-slate-400 mb-2">
        Stack after each hand{unit === 'bb' ? ' (in big blinds)' : ''}. Busts drop to zero and stay there until the player is back in a hand.
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Player stacks by hand">
        {gridVals.map((v, i) => (
          <g key={i}>
            <line x1={PAD.l} x2={W - PAD.r} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? '#64748b' : '#2a2f37'} strokeWidth={v === 0 ? 1.4 : 1} />
            <text x={PAD.l - 6} y={Y(v) + 3} textAnchor="end" fontSize="10" fill="#94a3b8">{fmtY(v)}</text>
          </g>
        ))}
        <text x={PAD.l} y={H - 6} fontSize="10" fill="#94a3b8">Hand 1</text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end" fontSize="10" fill="#94a3b8">Hand {maxHand}</text>
        {series.map((s) => {
          const color = profileColorForName(s.name);
          const pts = s.pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ');
          return (
            <g key={s.name}>
              <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
              {s.pts.length === 1 && <circle cx={X(s.pts[0].x)} cy={Y(s.pts[0].y)} r="3" fill={color} />}
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
        {series.map((s) => {
          const last = s.pts[s.pts.length - 1].y;
          const net = last - (s.startY ?? s.pts[0].y);
          const fmtV = (v) => (unit === 'bb' ? `${Math.round(v * 10) / 10} BB` : money(Math.round(v), currency));
          return (
            <span key={s.name} className="text-xs text-slate-300 flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: profileColorForName(s.name) }} />
              <span className="font-semibold">{s.name}</span>
              <span className="text-slate-400">now {fmtV(last)}</span>
              <span className={net > 0 ? 'text-emerald-400' : net < 0 ? 'text-rose-400' : 'text-slate-400'}>
                ({net > 0 ? '+' : ''}{fmtV(net)})
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
