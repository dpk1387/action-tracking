import React, { useMemo, useState } from 'react';
import {
  Undo2,
  Redo2,
  History,
  CheckCircle2,
  AlertTriangle,
  Palette,
  X,
  RotateCcw,
} from 'lucide-react';
import { money, potTotal } from '@/lib/poker';
import { getCashLedger } from '@/lib/cashLedger';

function summarizeSnapshot(snap, cur) {
  if (!snap) return { label: 'Initial state', street: '', pot: 0, player: '' };
  const hist = Array.isArray(snap.actionHistory) ? snap.actionHistory : [];
  const last = hist.length > 0 ? hist[hist.length - 1] : null;
  const potVal = snap.phase === 'awarded' ? 0 : (Number(potTotal(snap)) || 0);
  if (!last) {
    return {
      label: `Hand #${snap.handNumber || 1} start`,
      street: snap.street || 'preflop',
      pot: potVal,
      player: '',
    };
  }
  const type = String(last.type || last.action || '').toLowerCase();
  const amt = last.amount != null && Number(last.amount) > 0 ? ` ${money(last.amount, cur)}` : '';
  const actionText = last.action
    ? `${last.action}${amt && !String(last.action).includes(String(last.amount)) ? amt : ''}`
    : `${type}${amt}`;
  return {
    label: actionText || 'Action',
    street: last.street || snap.street || 'preflop',
    pot: potVal,
    player: last.playerName || last.player || '',
  };
}

/**
 * Compact live chip-flow health indicator + instant Undo/Redo + jumpable timeline drawer
 * tailored for fast one-handed mobile tracking.
 */
export default function LiveChipUndoBar({
  hand,
  history = [],
  redoHistory = [],
  onUndo,
  onRedo,
  onJumpToUndoIndex,
  onOpenVerifyTotal,
  onOpenAppearance,
  displayUnit = 'chips',
  onToggleUnit,
  compact = false,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const chipStatus = useMemo(() => {
    if (!hand) return null;
    const isCash = hand.mode === 'cash';
    const cur = isCash ? (hand.currency || '$') : '';
    const players = hand.players || [];
    const eliminated = hand.eliminatedPlayers || [];
    const pending = hand.pendingPlayers || [];
    const stacksSum = players.reduce((s, p) => s + (Number(p?.stack) || 0), 0);
    const pendingSum = pending.reduce((s, p) => s + (Number(p?.stack) || 0), 0);
    const inPot = hand.phase === 'awarded' ? 0 : (Number(potTotal(hand)) || 0);
    const trackedTotal = Math.round((stacksSum + pendingSum + inPot) * 100) / 100;

    let expected = trackedTotal;
    if (isCash) {
      const ledger = getCashLedger();
      const entries = Object.values(ledger || {});
      if (entries.length > 0) {
        const bought = entries.reduce((s, e) => s + (Number(e.boughtIn) || 0), 0);
        const out = entries.reduce((s, e) => s + (Number(e.cashedOut) || 0), 0);
        expected = Math.round((bought - out) * 100) / 100;
      } else {
        expected = Math.round([...players, ...eliminated].reduce((s, p) => s + (Number(p?.initialStack) || 0), 0) * 100) / 100;
      }
    } else {
      const startStack = Number(hand.startingStack) || 0;
      const rebuyChipAmt = Number(hand.rebuyChips) || startStack;
      const addOnChipAmt = Number(hand.addOnChips) || startStack;
      const seen = new Map();
      [...players, ...eliminated].forEach((p) => {
        if (!p?.name) return;
        const key = `${p.name}`;
        if (!seen.has(key)) seen.set(key, p);
        else {
          const prev = seen.get(key);
          seen.set(key, {
            ...prev,
            reentries: Math.max(Number(prev.reentries) || 0, Number(p.reentries) || 0),
            rebuys: Math.max(Number(prev.rebuys) || 0, Number(p.rebuys) || 0),
            addOns: Math.max(Number(prev.addOns) || 0, Number(p.addOns) || 0),
          });
        }
      });
      const uniq = [...seen.values()];
      const reent = uniq.reduce((s, p) => s + (Number(p.reentries) || 0), 0);
      const reb = uniq.reduce((s, p) => s + (Number(p.rebuys) || 0), 0);
      const adds = uniq.reduce((s, p) => s + (Number(p.addOns) || 0), 0);
      expected = Math.round(((uniq.length + reent) * startStack + reb * rebuyChipAmt + adds * addOnChipAmt) * 100) / 100;
    }

    const diff = Math.round((trackedTotal - expected) * 100) / 100;
    const balanced = Math.abs(diff) < 0.01;
    return { cur, trackedTotal, expected, diff, balanced };
  }, [hand]);

  if (!hand) return null;
  const cur = hand.mode === 'cash' ? (hand.currency || '$') : '';
  const canUndo = history.length > 0;
  const canRedo = redoHistory.length > 0;

  return (
    <>
      <div className={`flex items-center justify-between gap-1.5 rounded-xl border border-[#2a2f37] bg-[#14181e]/95 ${compact ? 'px-2 py-1' : 'px-2.5 py-1.5'} shadow-sm`}>
        {/* Left: Live Chip-Flow Check */}
        {chipStatus && (
          <button
            type="button"
            onClick={onOpenVerifyTotal}
            className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold tabular-nums cursor-pointer transition-colors min-h-[32px] ${
              chipStatus.balanced
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/50'
                : 'bg-rose-950/70 border-rose-500/70 text-rose-200 animate-pulse hover:bg-rose-900/70'
            }`}
            title={
              chipStatus.balanced
                ? 'Live chip flow is balanced — tap to inspect or adjust stacks'
                : `Chip flow discrepancy of ${chipStatus.diff > 0 ? '+' : ''}${money(chipStatus.diff, chipStatus.cur)} — tap to fix`
            }
          >
            {chipStatus.balanced ? (
              <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle size={13} className="text-rose-400 shrink-0" />
            )}
            <span className="truncate">
              {chipStatus.balanced
                ? money(chipStatus.trackedTotal, chipStatus.cur)
                : `${chipStatus.diff > 0 ? '+' : ''}${money(chipStatus.diff, chipStatus.cur)}`}
            </span>
          </button>
        )}

        {/* Right: Instant Undo / Redo / Timeline / Unit / Theme */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="h-[32px] px-2 rounded-lg bg-[#202630] hover:bg-[#2b3442] active:scale-95 border border-slate-700/80 text-slate-100 text-xs font-semibold flex items-center gap-1 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-all"
            title="Undo last action (Ctrl/Cmd+Z)"
          >
            <Undo2 size={13} />
            <span className="hidden sm:inline">Undo</span>
            {canUndo && (
              <span className="text-[10px] font-mono text-amber-300">{history.length}</span>
            )}
          </button>

          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="h-[32px] w-[32px] rounded-lg bg-[#202630] hover:bg-[#2b3442] active:scale-95 border border-slate-700/80 text-slate-100 flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-all"
            title="Redo action (Ctrl/Cmd+Shift+Z)"
            aria-label="Redo action"
          >
            <Redo2 size={13} />
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            disabled={!canUndo && !canRedo}
            className="h-[32px] w-[32px] rounded-lg bg-[#202630] hover:bg-[#2b3442] active:scale-95 border border-slate-700/80 text-slate-200 flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-all"
            title="Open undo timeline"
            aria-label="Open undo timeline"
          >
            <History size={13} />
          </button>

          {onToggleUnit && (
            <button
              type="button"
              onClick={onToggleUnit}
              className={`h-[32px] px-2 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                displayUnit === 'bb'
                  ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                  : 'bg-[#202630] border-slate-700/80 text-slate-300 hover:text-white'
              }`}
              title="Switch display between Chips and Big Blinds"
            >
              {displayUnit === 'bb' ? 'BB' : '#'}
            </button>
          )}

          {onOpenAppearance && (
            <button
              type="button"
              onClick={onOpenAppearance}
              className="h-[32px] w-[32px] rounded-lg bg-[#202630] hover:bg-[#2b3442] active:scale-95 border border-slate-700/80 text-amber-300 flex items-center justify-center cursor-pointer transition-all"
              title="Table theme & card deck"
              aria-label="Table theme & card deck"
            >
              <Palette size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Undo Timeline Drawer / Bottom Sheet */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-full sm:max-w-md max-h-[82dvh] rounded-t-2xl sm:rounded-2xl border border-slate-700 bg-[#14181f] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#101319]">
              <div className="flex items-center gap-2">
                <History size={16} className="text-amber-400" />
                <div>
                  <div className="text-sm font-bold text-white">Action Timeline</div>
                  <div className="text-[11px] text-slate-400">
                    Tap any step to jump straight back to that moment
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="overflow-y-auto p-3 space-y-1.5 flex-1">
              {/* Current live state */}
              {(() => {
                const curSum = summarizeSnapshot(hand, cur);
                return (
                  <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/35 px-3 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        <span>Current State</span>
                        {curSum.street && (
                          <span className="text-[10px] uppercase tracking-wider text-emerald-400/80">
                            {curSum.street}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-200 truncate mt-0.5">
                        {curSum.player ? `${curSum.player}: ` : ''}
                        {curSum.label}
                      </div>
                    </div>
                    <div className="text-xs font-mono font-bold text-white shrink-0">
                      Pot {money(curSum.pot, cur)}
                    </div>
                  </div>
                );
              })()}

              {/* Past undoable snapshots (most recent first) */}
              {history.length === 0 ? (
                <div className="text-center text-xs text-slate-500 py-4">
                  No earlier actions in this hand yet.
                </div>
              ) : (
                [...history]
                  .map((snap, idx) => ({ snap, idx }))
                  .reverse()
                  .map(({ snap, idx }) => {
                    const info = summarizeSnapshot(snap, cur);
                    const stepsBack = history.length - idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          onJumpToUndoIndex?.(idx);
                          setDrawerOpen(false);
                        }}
                        className="w-full text-left rounded-xl border border-slate-800 bg-[#1a1f28] hover:border-amber-500/50 hover:bg-[#222834] px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                            <RotateCcw size={10} className="text-amber-400" />
                            <span>{stepsBack} {stepsBack === 1 ? 'step' : 'steps'} back</span>
                            {info.street && <span>· {info.street}</span>}
                          </div>
                          <div className="text-xs font-semibold text-white truncate mt-0.5">
                            {info.player ? `${info.player}: ` : ''}
                            {info.label}
                          </div>
                        </div>
                        <div className="text-[11px] font-mono text-slate-300 shrink-0">
                          Pot {money(info.pot, cur)}
                        </div>
                      </button>
                    );
                  })
              )}

              {/* Redo preview */}
              {redoHistory.length > 0 && (
                <div className="pt-2 border-t border-slate-800 mt-2 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-sky-400 px-1">
                    Available to Redo ({redoHistory.length})
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onRedo?.();
                      setDrawerOpen(false);
                    }}
                    className="w-full text-left rounded-xl border border-sky-500/40 bg-sky-950/30 hover:bg-sky-900/40 px-3 py-2 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-sky-200 truncate">
                        {(() => {
                          const nxt = summarizeSnapshot(redoHistory[redoHistory.length - 1], cur);
                          return `${nxt.player ? `${nxt.player}: ` : ''}${nxt.label}`;
                        })()}
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1 shrink-0">
                      <Redo2 size={12} /> Redo
                    </span>
                  </button>
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-800 bg-[#101319] flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={!canUndo}
                onClick={() => {
                  onUndo?.();
                  if (history.length <= 1) setDrawerOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Undo2 size={14} /> Undo 1 Step
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
