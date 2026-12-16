import React, { useEffect, useState } from 'react';
import { money } from '@/lib/poker';

// Cash All-In or Fold: after every hand, choose who rebuys (+ one starting
// stack) and who ratholes back down to exactly the starting stack.
export default function AofHandEndModal({ hand, rebuyChips, initialStack, currency = '', onConfirm, onSkip }) {
  const sym = currency || hand?.currency || '';
  const [rebuyIds, setRebuyIds] = useState(() => new Set((hand?.players || []).filter((p) => (p.stack || 0) <= 0).map((p) => p.id)));
  const [ratholeIds, setRatholeIds] = useState(() => new Set());
  const [rebuySeats, setRebuySeats] = useState(() => new Set());

  const toggle = (setter, value) => setter((prev) => {
    const next = new Set(prev);
    if (next.has(value)) next.delete(value); else next.add(value);
    return next;
  });
  const toggleRebuy = (id) => { toggle(setRebuyIds, id); setRatholeIds((prev) => { const n = new Set(prev); n.delete(id); return n; }); };
  const toggleRathole = (id) => { toggle(setRatholeIds, id); setRebuyIds((prev) => { const n = new Set(prev); n.delete(id); return n; }); };

  const players = hand?.players || [];
  const eliminated = hand?.eliminatedPlayers || [];
  const hasBusts = players.some((p) => (Number(p.stack) || 0) <= 0) || eliminated.length > 0;

  // Quick keys: Enter applies rebuys/ratholes, Esc skips straight to next hand.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        onConfirm({ rebuyIds, ratholeIds, rebuySeats });
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onSkip?.();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rebuyIds, ratholeIds, rebuySeats, onConfirm, onSkip]);

  const rebuyAllBusts = () => {
    const bustIds = new Set(players.filter((p) => (Number(p.stack) || 0) <= 0).map((p) => p.id));
    setRebuyIds(bustIds);
    setRebuySeats(new Set(eliminated.map((e) => Number(e.seat))));
    setRatholeIds((prev) => new Set([...prev].filter((id) => !bustIds.has(id))));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-[#2a2f37] bg-[#161a22] p-6 shadow-2xl flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-bold text-white">All-In or Fold — Rebuys &amp; Ratholes</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Rebuy adds {money(rebuyChips, sym)} (one starting stack). Rathole returns a stack to exactly {money(initialStack, sym)} — no more, no less.
          </p>
        </div>

        {hasBusts && (
          <button
            type="button"
            onClick={rebuyAllBusts}
            className="w-full rounded-xl bg-emerald-900/60 hover:bg-emerald-800/70 border border-emerald-700/60 text-emerald-200 font-bold text-sm py-2 cursor-pointer transition-colors"
          >
            All busts rebuy
          </button>
        )}

        <div className="space-y-1.5">
          {players.map((p) => {
            const stack = Number(p.stack) || 0;
            const canRathole = stack > initialStack;
            const isRebuy = rebuyIds.has(p.id);
            const isRathole = ratholeIds.has(p.id);
            return (
              <div key={p.id} className="flex items-center gap-2 rounded-xl border border-[#2a3444] bg-[#1a202c] px-3.5 py-2.5">
                <div className="flex-1 min-w-0">
                  <span className="font-bold text-sm text-slate-200 truncate block">{p.name}</span>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {money(stack, sym)}
                    {isRebuy && <span className="text-emerald-400 font-semibold"> → {money(stack + rebuyChips, sym)}</span>}
                    {isRathole && <span className="text-amber-300 font-semibold"> → {money(initialStack, sym)}</span>}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleRebuy(p.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${isRebuy ? 'bg-emerald-600 text-white' : 'bg-[#2a2f37] text-slate-200 hover:bg-[#363c45]'}`}
                >
                  Rebuy +{money(rebuyChips, sym)}
                </button>
                <button
                  type="button"
                  disabled={!canRathole}
                  onClick={() => toggleRathole(p.id)}
                  title={canRathole ? `Remove chips back down to ${money(initialStack, sym)}` : 'Stack is already at or below the starting stack'}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${isRathole ? 'bg-amber-600 text-white' : 'bg-[#2a2f37] text-slate-200 hover:bg-[#363c45]'} disabled:opacity-35 disabled:cursor-not-allowed`}
                >
                  Rathole
                </button>
              </div>
            );
          })}

          {eliminated.map((e) => {
            const seat = Number(e.seat);
            const isRebuy = rebuySeats.has(seat);
            return (
              <div key={`elim-${seat}`} className="flex items-center gap-2 rounded-xl border border-rose-900/60 bg-[#1a202c] px-3.5 py-2.5">
                <div className="flex-1 min-w-0">
                  <span className="font-bold text-sm text-slate-200 truncate block">{e.name}</span>
                  <span className="text-xs text-rose-300">Busted</span>
                </div>
                <button
                  type="button"
                  onClick={() => toggle(setRebuySeats, seat)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${isRebuy ? 'bg-emerald-600 text-white' : 'bg-[#2a2f37] text-slate-200 hover:bg-[#363c45]'}`}
                >
                  Rebuy +{money(rebuyChips, sym)}
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onSkip?.()}
            className="flex-1 rounded-xl bg-[#2a2f37] hover:bg-[#363c45] text-slate-200 font-semibold text-sm py-2.5 cursor-pointer transition-colors"
          >
            No rebuys — next hand <span className="text-[10px] text-slate-500 font-normal">Esc</span>
          </button>
          <button
            type="button"
            onClick={() => onConfirm({ rebuyIds, ratholeIds, rebuySeats })}
            className="flex-1 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-sm py-2.5 cursor-pointer shadow-lg shadow-emerald-950/40 transition-colors"
          >
            Apply &amp; next hand <span className="text-[10px] text-emerald-200/70 font-normal">↵</span>
          </button>
        </div>
      </div>
    </div>
  );
}
