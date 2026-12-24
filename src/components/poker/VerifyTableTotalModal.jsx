import React, { useMemo, useState, useEffect } from 'react';
import { X, CheckCircle2, AlertTriangle, Calculator, Pencil } from 'lucide-react';
import { money, parseAmount, potTotal } from '@/lib/poker';
import { getCashLedger } from '@/lib/cashLedger';

/**
 * Verifies that chips currently on the table (plus any active pot) match
 * total chips issued via buy-ins, rebuys, re-entries, add-ons, and cash-outs.
 * Supports an optional manual physical chip count check and direct stack edits
 * if a stack count is off.
 */
export default function VerifyTableTotalModal({ hand, onApplyStacks, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const [countedInput, setCountedInput] = useState('');
  const [editingStacks, setEditingStacks] = useState(false);
  const [stackInputs, setStackInputs] = useState(() => {
    const init = {};
    (hand?.players || []).forEach((p) => {
      init[p.id] = String(Number(p?.stack) || 0);
    });
    return init;
  });

  useEffect(() => {
    const next = {};
    (hand?.players || []).forEach((p) => {
      next[p.id] = String(Number(p?.stack) || 0);
    });
    setStackInputs(next);
  }, [hand?.players]);

  const summary = useMemo(() => {
    if (!hand) return null;
    const isCash = hand.mode === 'cash';
    const cur = isCash ? (hand.currency || '$') : '';
    const players = hand.players || [];
    const eliminated = hand.eliminatedPlayers || [];
    const pending = hand.pendingPlayers || [];
    const stacksSum = players.reduce((s, p) => s + (Number(p?.stack) || 0), 0);
    const pendingSum = pending.reduce((s, p) => s + (Number(p?.stack) || 0), 0);
    const inPot = hand.phase === 'awarded'
      ? (Number(hand.nextRollOverPot) || 0)
      : ((Number(potTotal(hand)) || 0) + (Number(hand.pendingPenaltyRollover) || 0));
    const trackedTotal = Math.round((stacksSum + pendingSum + inPot) * 100) / 100;

    if (isCash) {
      const ledger = getCashLedger();
      const entries = Object.values(ledger || {});
      const totalBoughtIn = entries.reduce((s, e) => s + (Number(e.boughtIn) || 0), 0);
      const totalCashedOut = entries.reduce((s, e) => s + (Number(e.cashedOut) || 0), 0);
      const hasLedger = entries.length > 0;
      const expected = hasLedger
        ? Math.round((totalBoughtIn - totalCashedOut) * 100) / 100
        : Math.round([...players, ...eliminated].reduce((s, p) => s + (Number(p?.initialStack) || 0), 0) * 100) / 100;
      const diff = Math.round((trackedTotal - expected) * 100) / 100;
      return {
        isCash,
        cur,
        hasLedger,
        totalBoughtIn,
        totalCashedOut,
        stacksSum,
        pendingSum,
        inPot,
        trackedTotal,
        expected,
        diff,
      };
    }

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
    const uniquePlayers = [...seen.values()];
    const initialEntries = uniquePlayers.length;
    const totalReentries = uniquePlayers.reduce((s, p) => s + (Number(p.reentries) || 0), 0);
    const totalRebuys = uniquePlayers.reduce((s, p) => s + (Number(p.rebuys) || 0), 0);
    const totalAddOns = uniquePlayers.reduce((s, p) => s + (Number(p.addOns) || 0), 0);
    const expected = Math.round(((initialEntries + totalReentries) * startStack + totalRebuys * rebuyChipAmt + totalAddOns * addOnChipAmt) * 100) / 100;
    const diff = Math.round((trackedTotal - expected) * 100) / 100;
    return {
      isCash,
      cur,
      initialEntries,
      totalReentries,
      totalRebuys,
      totalAddOns,
      startStack,
      stacksSum,
      pendingSum,
      inPot,
      trackedTotal,
      expected,
      diff,
    };
  }, [hand]);

  const parsedStacks = useMemo(() => {
    const out = {};
    let sum = 0;
    (hand?.players || []).forEach((p) => {
      const raw = stackInputs[p.id];
      const val = raw != null && String(raw).trim() !== '' ? (parseAmount(String(raw)) ?? Number(raw)) : Number(p.stack);
      const safe = Number.isFinite(val) && val >= 0 ? Math.round(val * 100) / 100 : (Number(p.stack) || 0);
      out[p.id] = safe;
      sum += safe;
    });
    return { map: out, sum: Math.round(sum * 100) / 100 };
  }, [hand?.players, stackInputs]);

  if (!summary) return null;
  const fmt = (v) => money(v, summary.cur);
  const balanced = Math.abs(summary.diff) < 0.01;
  const countedVal = countedInput.trim() !== '' ? parseAmount(countedInput) : null;
  const countedDiff = countedVal != null ? Math.round((countedVal - summary.expected) * 100) / 100 : null;
  const countedOk = countedDiff != null && Math.abs(countedDiff) < 0.01;
  const hasAnyError = !balanced || (countedDiff != null && !countedOk);
  const showStackEditor = Boolean(onApplyStacks) && (editingStacks || hasAnyError);

  const editedTrackedTotal = Math.round((parsedStacks.sum + summary.pendingSum + summary.inPot) * 100) / 100;
  const editedDiff = Math.round((editedTrackedTotal - summary.expected) * 100) / 100;
  const editedBalanced = Math.abs(editedDiff) < 0.01;
  const stacksChanged = (hand?.players || []).some((p) => Math.abs((parsedStacks.map[p.id] ?? 0) - (Number(p.stack) || 0)) >= 0.01);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#2a2f37] bg-[#161a22] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator size={18} className="text-amber-400" />
            <h2 className="text-lg font-bold text-white">Verify Table Total</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
            <X size={18} />
          </button>
        </div>

        <div className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
          balanced
            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
            : 'bg-rose-950/40 border-rose-500/50 text-rose-200'
        }`}>
          <div className="flex items-center gap-2.5">
            {balanced ? <CheckCircle2 size={20} className="text-emerald-400 shrink-0" /> : <AlertTriangle size={20} className="text-rose-400 shrink-0" />}
            <div className="text-sm font-semibold">
              {balanced
                ? 'Table total is balanced'
                : `Discrepancy: ${summary.diff > 0 ? '+' : ''}${fmt(summary.diff)} ${summary.diff > 0 ? 'over' : 'short'}`}
            </div>
          </div>
          {balanced && onApplyStacks && !editingStacks && (
            <button
              type="button"
              onClick={() => setEditingStacks(true)}
              className="text-[11px] font-semibold text-emerald-300 hover:text-white flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Pencil size={12} /> Edit stacks
            </button>
          )}
        </div>

        <div className="rounded-xl border border-[#2a2f37] bg-[#11141b] p-3.5 space-y-2 text-xs">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">Expected Chips in Play</div>
          {summary.isCash ? (
            <>
              <div className="flex justify-between text-slate-300">
                <span>Total buy-ins &amp; rebuys</span>
                <span className="font-mono">{fmt(summary.totalBoughtIn)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Total cashed out</span>
                <span className="font-mono">-{fmt(summary.totalCashedOut)}</span>
              </div>
              {!summary.hasLedger && (
                <div className="text-[11px] text-amber-300/80 pt-0.5">
                  No cash ledger entries found; using initial stacks as baseline.
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex justify-between text-slate-300">
                <span>Entries ({summary.initialEntries}{summary.totalReentries > 0 ? ` + ${summary.totalReentries} re-entr${summary.totalReentries === 1 ? 'y' : 'ies'}` : ''})</span>
                <span className="font-mono">{fmt((summary.initialEntries + summary.totalReentries) * summary.startStack)}</span>
              </div>
              {summary.totalRebuys > 0 && (
                <div className="flex justify-between text-slate-300">
                  <span>Rebuys ({summary.totalRebuys})</span>
                  <span className="font-mono">+{fmt(summary.totalRebuys * (Number(hand.rebuyChips) || summary.startStack))}</span>
                </div>
              )}
              {summary.totalAddOns > 0 && (
                <div className="flex justify-between text-slate-300">
                  <span>Add-ons ({summary.totalAddOns})</span>
                  <span className="font-mono">+{fmt(summary.totalAddOns * (Number(hand.addOnChips) || summary.startStack))}</span>
                </div>
              )}
            </>
          )}
          <div className="flex justify-between pt-2 border-t border-[#2a2f37] text-sm font-bold text-white">
            <span>Expected total</span>
            <span className="font-mono">{fmt(summary.expected)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#2a2f37] bg-[#11141b] p-3.5 space-y-2 text-xs">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">Currently Tracked</div>
          <div className="flex justify-between text-slate-300">
            <span>Active player stacks</span>
            <span className="font-mono">{fmt(summary.stacksSum)}</span>
          </div>
          {summary.pendingSum > 0 && (
            <div className="flex justify-between text-slate-300">
              <span>Pending buy-ins / re-entries</span>
              <span className="font-mono">{fmt(summary.pendingSum)}</span>
            </div>
          )}
          {summary.inPot > 0 && (
            <div className="flex justify-between text-slate-300">
              <span>{hand.phase === 'awarded' ? 'Roll-over pot (carried to next hand)' : 'Current pot (un-awarded)'}</span>
              <span className="font-mono">{fmt(summary.inPot)}</span>
            </div>
          )}
          <div className="flex justify-between pt-2 border-t border-[#2a2f37] text-sm font-bold text-white">
            <span>Tracked total</span>
            <span className="font-mono">{fmt(summary.trackedTotal)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#2a2f37] bg-[#11141b] p-3.5 space-y-2">
          <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400 block">
            Optional physical chip count
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={countedInput}
            onChange={(e) => setCountedInput(e.target.value)}
            placeholder="Enter counted chips (e.g. 25000 or 25K)"
            className="w-full rounded-lg bg-[#0d1016] border border-[#2a2f37] px-3 py-2 text-sm text-white font-mono"
          />
          {countedDiff != null && (
            <div className={`text-xs font-semibold flex items-center gap-1.5 ${countedOk ? 'text-emerald-300' : 'text-amber-300'}`}>
              {countedOk ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
              {countedOk
                ? 'Physical count matches expected total!'
                : `Physical count is ${countedDiff > 0 ? '+' : ''}${fmt(countedDiff)} ${countedDiff > 0 ? 'over' : 'short'} expected.`}
            </div>
          )}
        </div>

        {showStackEditor && (
          <div className="rounded-xl border border-amber-500/40 bg-[#11141b] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                Enter Corrected Stacks
              </div>
              <div className={`text-[11px] font-mono font-semibold ${editedBalanced ? 'text-emerald-300' : 'text-amber-300'}`}>
                New diff: {editedDiff > 0 ? '+' : ''}{fmt(editedDiff)}
              </div>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {(hand?.players || []).map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-200 truncate flex-1">
                    {p.name || `Seat ${p.seat}`}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={stackInputs[p.id] ?? ''}
                    onChange={(e) => setStackInputs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    className="w-28 rounded-lg bg-[#0d1016] border border-[#2a2f37] px-2.5 py-1.5 text-xs text-white font-mono text-right"
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between text-xs pt-1 border-t border-[#2a2f37] text-slate-300">
              <span>New tracked total</span>
              <span className="font-mono font-bold text-white">{fmt(editedTrackedTotal)}</span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const reset = {};
                  (hand?.players || []).forEach((p) => { reset[p.id] = String(Number(p?.stack) || 0); });
                  setStackInputs(reset);
                  setEditingStacks(false);
                }}
                className="px-3 py-2 rounded-lg bg-[#222834] hover:bg-[#2d3545] text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                disabled={!stacksChanged}
                onClick={() => {
                  onApplyStacks?.(parsedStacks.map);
                  setEditingStacks(false);
                }}
                className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-white cursor-pointer"
              >
                Save new stacks
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm font-semibold text-white cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
}
