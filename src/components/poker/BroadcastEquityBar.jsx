import React from 'react';
import { Percent, Sparkles } from 'lucide-react';
import { SUIT_SYMBOL, SUIT_RED, rankDisplay } from '@/lib/poker';

function MiniOutChip({ card }) {
  const isRed = SUIT_RED[card.suit];
  return (
    <span className="inline-flex items-center justify-center gap-0.5 px-1.5 py-0.5 rounded bg-white text-slate-900 border border-slate-300 font-mono text-[10px] font-bold leading-none shadow-xs select-none">
      <span>{rankDisplay(card.rank)}</span>
      <span className={isRed ? 'text-rose-600' : 'text-slate-950'}>{SUIT_SYMBOL[card.suit]}</span>
    </span>
  );
}

const BAR_COLORS = [
  'bg-emerald-500',
  'bg-sky-500',
  'bg-amber-400',
  'bg-purple-500',
  'bg-rose-500',
  'bg-cyan-400',
];

export default function BroadcastEquityBar({ equityData, compact = false, hideAmounts = false }) {
  if (!equityData) return null;
  const { rows = [], splitPct, potOdds, boardCount } = equityData;
  const showMatchup = rows.length >= 2;
  if (!showMatchup && !potOdds) return null;

  return (
    <div
      className={`rounded-2xl border border-white/15 bg-black/50 backdrop-blur-sm shadow-xl ${
        compact ? 'p-3 space-y-2.5' : 'px-4 py-3 space-y-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
          <Sparkles size={12} />
          <span>Live Equity &amp; Outs</span>
          {boardCount >= 3 && boardCount < 5 && (
            <span className="text-[10px] font-mono text-slate-400 normal-case">
              · {5 - boardCount} card{5 - boardCount === 1 ? '' : 's'} to come
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {splitPct != null && splitPct >= 0.5 && (
            <span className="px-2 py-0.5 rounded-md bg-slate-800/90 border border-white/10 text-[11px] font-mono font-bold text-amber-200 tabular-nums">
              Chop {Math.round(splitPct)}%
            </span>
          )}
          {!hideAmounts && potOdds && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-950/80 border border-sky-500/40 text-[11px] font-mono font-bold text-sky-200 tabular-nums">
              <Percent size={10} />
              Pot Odds {potOdds.ratioLabel} ({Math.round(potOdds.requiredPct)}% req)
            </span>
          )}
        </div>
      </div>

      {showMatchup && (
        <>
          {/* Combined tug-of-war equity bar */}
          <div className="w-full h-2.5 rounded-full overflow-hidden bg-slate-900 border border-white/10 flex">
            {rows.map((r, idx) => {
              const w = r.winPct ?? 0;
              if (w <= 0) return null;
              return (
                <div
                  key={r.id}
                  style={{ width: `${w}%` }}
                  className={`${BAR_COLORS[idx % BAR_COLORS.length]} h-full transition-all duration-300`}
                  title={`${r.name}: ${Math.round(w)}%`}
                />
              );
            })}
            {splitPct != null && splitPct > 0.5 && (
              <div
                style={{ width: `${Math.min(100, splitPct)}%` }}
                className="bg-slate-400/70 h-full transition-all duration-300"
                title={`Chop: ${Math.round(splitPct)}%`}
              />
            )}
          </div>

          {/* Per-player equity + outs */}
          <div className={`grid gap-2 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
            {rows.map((r, idx) => {
              const barColor = BAR_COLORS[idx % BAR_COLORS.length];
              const pctLabel =
                r.isGuaranteedChop
                  ? 'S'
                  : r.winPct == null
                  ? '—'
                  : r.winPct >= 99.9
                  ? '100%'
                  : r.winPct > 0 && r.winPct < 0.5
                  ? '<1%'
                  : `${Math.round(r.winPct)}%`;
              const visibleOuts = r.outs.slice(0, compact ? 10 : 12);
              const extraOuts = Math.max(0, r.outs.length - visibleOuts.length);

              return (
                <div
                  key={r.id}
                  className={`rounded-xl border px-3 py-2 flex flex-col gap-1.5 ${
                    r.isGuaranteedChop
                      ? 'bg-amber-950/35 border-amber-500/50'
                      : r.drawingDead
                      ? 'bg-rose-950/45 border-rose-500/50'
                      : idx === 0 && (r.winPct ?? 0) >= 50
                      ? 'bg-emerald-950/40 border-emerald-500/45'
                      : 'bg-black/40 border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${barColor}`} />
                      <span className="text-xs font-bold text-white truncate">{r.name}</span>
                      {r.isGuaranteedChop && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-[9px] font-black uppercase tracking-wider text-amber-200 shrink-0">
                          Chop
                        </span>
                      )}
                      {r.drawingDead && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-600/30 border border-rose-400/50 text-[9px] font-black uppercase tracking-wider text-rose-200 shrink-0">
                          Dead
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!r.isGuaranteedChop && r.outsCount != null && !r.drawingDead && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums ${
                            r.outsCount > 0
                              ? 'bg-amber-500/20 border border-amber-400/40 text-amber-200'
                              : 'bg-slate-800 border border-white/10 text-slate-400'
                          }`}
                        >
                          {r.outsCount} {r.outsCount === 1 ? 'out' : 'outs'}
                        </span>
                      )}
                      <span
                        title={r.isGuaranteedChop ? 'Guaranteed chop / split' : undefined}
                        className={`font-mono text-sm font-black tabular-nums ${
                          r.isGuaranteedChop ? 'text-amber-300' : 'text-white'
                        }`}
                      >
                        {pctLabel}
                      </span>
                    </div>
                  </div>

                  {visibleOuts.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      {visibleOuts.map((c, ci) => (
                        <MiniOutChip key={`${c.rank}${c.suit}${ci}`} card={c} />
                      ))}
                      {extraOuts > 0 && (
                        <span className="text-[10px] font-mono font-bold text-slate-400 pl-0.5">
                          +{extraOuts}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
