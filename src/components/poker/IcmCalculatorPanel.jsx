import React, { useMemo, useState } from 'react';
import { Plus, Trash2, RotateCcw } from 'lucide-react';
import { calculateICM, calculateChipChop, formatCalcMoney } from '@/lib/calculators';

function ordinal(n) {
  const num = Number(n) || 0;
  const s = ['th', 'st', 'nd', 'rd'];
  const v = num % 100;
  return `${num}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function makeEmptyRows(count = 10) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `row_${idx + 1}_${Math.random().toString(36).slice(2, 7)}`,
    payout: '',
    chips: '',
    name: '',
  }));
}

export default function IcmCalculatorPanel({
  initialRows = null,
  showPlayerNames = false,
  showChipChopDefault = false,
  allowChipChopToggle = true,
  compact = false,
}) {
  const [rows, setRows] = useState(() => {
    if (Array.isArray(initialRows) && initialRows.length > 0) {
      return initialRows.map((r, idx) => ({
        id: r.id || `row_${idx + 1}_${Math.random().toString(36).slice(2, 7)}`,
        payout: r.payout !== undefined && r.payout !== null ? String(r.payout) : '',
        chips: r.chips !== undefined && r.chips !== null ? String(r.chips) : '',
        name: r.name || `Player ${idx + 1}`,
      }));
    }
    return makeEmptyRows(10);
  });
  const [showChipChop, setShowChipChop] = useState(showChipChopDefault);

  const numericPayouts = useMemo(
    () => rows.map((r) => Math.max(0, Number(String(r.payout).replace(/,/g, '')) || 0)),
    [rows]
  );
  const numericStacks = useMemo(
    () => rows.map((r) => Math.max(0, Number(String(r.chips).replace(/,/g, '')) || 0)),
    [rows]
  );

  const icm = useMemo(
    () => calculateICM(numericStacks, numericPayouts),
    [numericStacks, numericPayouts]
  );
  const chipChop = useMemo(
    () => calculateChipChop(numericStacks, numericPayouts),
    [numericStacks, numericPayouts]
  );

  const activePlayers = numericStacks.filter((s) => s > 0).length;
  const payingPositions = numericPayouts.filter((p) => p > 0).length;
  const icmSum = icm.evs.reduce((s, v) => s + v, 0);
  const hasInputs = icm.totalChips > 0 && icm.totalPool > 0;

  const updateRow = (id, field, value) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `row_${prev.length + 1}_${Math.random().toString(36).slice(2, 7)}`,
        payout: '',
        chips: '',
        name: `Player ${prev.length + 1}`,
      },
    ]);
  };

  const removeLastRow = () => {
    setRows((prev) => (prev.length > 2 ? prev.slice(0, -1) : prev));
  };

  const clearAll = () => {
    setRows((prev) => prev.map((r) => ({ ...r, payout: '', chips: '' })));
  };

  const equalizeStacks = () => {
    const activeTotal = numericStacks.reduce((s, v) => s + v, 0);
    if (activeTotal <= 0) return;
    const count = activePlayers || rows.length;
    const each = Math.round(activeTotal / count);
    setRows((prev) =>
      prev.map((r, i) => ({
        ...r,
        chips: numericStacks[i] > 0 || activePlayers === 0 ? String(each) : r.chips,
      }))
    );
  };

  return (
    <div className="space-y-4">
      {/* Top summary bar */}
      <div className={`grid grid-cols-2 ${showChipChop ? 'sm:grid-cols-4' : 'sm:grid-cols-4'} gap-2.5`}>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Prize Pool</div>
          <div className="text-base font-bold text-amber-300 tabular-nums">
            {formatCalcMoney(icm.totalPool)}
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Total Chips</div>
          <div className="text-base font-bold text-slate-100 tabular-nums">
            {icm.totalChips.toLocaleString('en-US')}
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Players / Paid</div>
          <div className="text-base font-bold text-slate-100 tabular-nums">
            {activePlayers} / {payingPositions}
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">ICM Sum</div>
          <div className="text-base font-bold text-emerald-300 tabular-nums">
            {formatCalcMoney(icmSum)}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addRow}
            className="px-3 py-1.5 rounded-lg bg-[#1d2430] hover:bg-[#273142] border border-slate-700 text-xs font-semibold text-slate-100 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus size={14} /> Add row
          </button>
          <button
            type="button"
            onClick={removeLastRow}
            disabled={rows.length <= 2}
            className="px-3 py-1.5 rounded-lg bg-[#1d2430] hover:bg-[#273142] disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Trash2 size={13} /> Remove row
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="px-3 py-1.5 rounded-lg bg-[#151921] hover:bg-[#1d2430] border border-slate-800 text-xs font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RotateCcw size={13} /> Clear
          </button>
          {showPlayerNames && icm.totalChips > 0 && (
            <button
              type="button"
              onClick={equalizeStacks}
              className="px-3 py-1.5 rounded-lg bg-[#151921] hover:bg-[#1d2430] border border-slate-800 text-xs font-medium text-slate-300 cursor-pointer transition-colors"
            >
              Even stacks
            </button>
          )}
        </div>

        {allowChipChopToggle && (
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showChipChop}
              onChange={(e) => setShowChipChop(e.target.checked)}
              className="rounded border-slate-600 bg-[#0e1219] text-emerald-500 focus:ring-emerald-500/40"
            />
            Show Chip Chop comparison
          </label>
        )}
      </div>

      {/* Main 3-column ICM table (+ optional Chip Chop column inside comparison mode) */}
      <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#151921] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 px-3 w-16 font-semibold">Place</th>
                {showPlayerNames && <th className="py-2.5 px-3 font-semibold min-w-[120px]">Player</th>}
                <th className="py-2.5 px-3 font-semibold min-w-[130px]">Payouts</th>
                <th className="py-2.5 px-3 font-semibold min-w-[130px]">Chips</th>
                <th className="py-2.5 px-3 font-semibold min-w-[180px]">
                  ICM Result <span className="normal-case font-normal text-slate-500">(diff vs payout)</span>
                </th>
                {showChipChop && (
                  <th className="py-2.5 px-3 font-semibold min-w-[140px]">Chip Chop</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rows.map((row, idx) => {
                const payoutVal = numericPayouts[idx];
                const stackVal = numericStacks[idx];
                const icmVal = icm.evs[idx] || 0;
                const diff = icmVal - payoutVal;
                const hasActivity = hasInputs && (stackVal > 0 || payoutVal > 0);
                const diffSign = diff > 0.004 ? '+' : '';
                const diffColor =
                  !hasActivity || Math.abs(diff) < 0.005
                    ? 'text-slate-400'
                    : diff > 0
                      ? 'text-emerald-400'
                      : 'text-rose-400';

                const chopVal = chipChop.values[idx] || 0;
                const chopDiff = chopVal - payoutVal;
                const chopSign = chopDiff > 0.004 ? '+' : '';

                return (
                  <tr
                    key={row.id}
                    className={`transition-colors ${idx % 2 === 0 ? 'bg-[#0e1219]' : 'bg-[#121721]/60'}`}
                  >
                    <td className={`${compact ? 'py-1.5' : 'py-2'} px-3 text-xs font-bold text-slate-300 tabular-nums whitespace-nowrap`}>
                      {ordinal(idx + 1)}
                    </td>
                    {showPlayerNames && (
                      <td className={`${compact ? 'py-1.5' : 'py-2'} px-3`}>
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) => updateRow(row.id, 'name', e.target.value)}
                          placeholder={`Player ${idx + 1}`}
                          className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/70"
                        />
                      </td>
                    )}
                    <td className={`${compact ? 'py-1.5' : 'py-2'} px-3`}>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={row.payout}
                        onChange={(e) => updateRow(row.id, 'payout', e.target.value)}
                        placeholder="0.00"
                        className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-amber-200 tabular-nums placeholder:text-slate-600 focus:outline-none focus:border-amber-500/70"
                      />
                    </td>
                    <td className={`${compact ? 'py-1.5' : 'py-2'} px-3`}>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={row.chips}
                        onChange={(e) => updateRow(row.id, 'chips', e.target.value)}
                        placeholder="0"
                        className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-slate-100 tabular-nums placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/70"
                      />
                    </td>
                    <td className={`${compact ? 'py-1.5' : 'py-2'} px-3 text-sm font-semibold tabular-nums whitespace-nowrap`}>
                      {hasActivity ? (
                        <span>
                          <span className="text-slate-100">{formatCalcMoney(icmVal)}</span>{' '}
                          <span className={diffColor}>
                            ({diffSign}{formatCalcMoney(diff)})
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    {showChipChop && (
                      <td className={`${compact ? 'py-1.5' : 'py-2'} px-3 text-sm tabular-nums whitespace-nowrap`}>
                        {hasInputs && stackVal > 0 ? (
                          <span>
                            <span className="text-sky-200 font-semibold">{formatCalcMoney(chopVal)}</span>{' '}
                            <span className="text-xs text-slate-400">
                              ({chopSign}{formatCalcMoney(chopDiff)})
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {!hasInputs && (
        <p className="text-xs text-slate-400">
          Enter payout amounts in column 1 and remaining player chip stacks in column 2. Each result displays{' '}
          <span className="text-slate-200 font-medium">value (difference)</span> compared to that row&apos;s payout.
        </p>
      )}
    </div>
  );
}
