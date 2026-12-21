import React, { useMemo, useState } from 'react';
import { calculateTournamentPayouts, formatCalcMoney } from '@/lib/calculators';

function ordinal(n) {
  const num = Number(n) || 0;
  const s = ['th', 'st', 'nd', 'rd'];
  const v = num % 100;
  return `${num}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

export default function PayoutsCalculatorPanel() {
  const [entries, setEntries] = useState('18');
  const [buyIn, setBuyIn] = useState('50');
  const [feePct, setFeePct] = useState('0');
  const [poolOverride, setPoolOverride] = useState('');
  const [placesPaid, setPlacesPaid] = useState('4');
  const [steepness, setSteepness] = useState(55);

  const res = useMemo(
    () =>
      calculateTournamentPayouts({
        entries: Number(entries),
        buyIn: Number(buyIn),
        feePct: Number(feePct),
        poolOverride,
        placesPaid: Number(placesPaid),
        steepness,
      }),
    [entries, buyIn, feePct, poolOverride, placesPaid, steepness]
  );

  const applyPlacesPreset = (count) => {
    const capped = Math.max(1, Math.min(Math.max(1, Math.floor(Number(entries) || 1)), count));
    setPlacesPaid(String(capped));
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-800 bg-[#151921] p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Entries</span>
            <input
              type="number"
              min="1"
              step="1"
              value={entries}
              onChange={(e) => setEntries(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Buy-in ($)</span>
            <input
              type="number"
              min="0"
              step="any"
              value={buyIn}
              onChange={(e) => setBuyIn(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Rake / fee (%)</span>
            <input
              type="number"
              min="0"
              max="99"
              step="1"
              value={feePct}
              onChange={(e) => setFeePct(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Places paid</span>
            <input
              type="number"
              min="1"
              step="1"
              value={placesPaid}
              onChange={(e) => setPlacesPaid(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block col-span-2 sm:col-span-1">
            <span className="block text-xs font-medium text-slate-300 mb-1">Pool override</span>
            <input
              type="number"
              min="0"
              step="any"
              value={poolOverride}
              onChange={(e) => setPoolOverride(e.target.value)}
              placeholder="Auto"
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-amber-200 placeholder:text-slate-600 tabular-nums focus:outline-none focus:border-amber-500"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex-1 min-w-[220px]">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
              <span>Steepness (flat → top-heavy)</span>
              <span className="text-slate-200 font-medium tabular-nums">{steepness}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={steepness}
              onChange={(e) => setSteepness(Number(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: 'WTA', count: 1 },
              { label: 'Top 2', count: 2 },
              { label: 'Top 3', count: 3 },
              { label: '15% field', count: Math.max(1, Math.round((Number(entries) || 1) * 0.15)) },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPlacesPreset(p.count)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-800 bg-[#0e1219] text-slate-300 hover:bg-[#1d2430] cursor-pointer transition-colors whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Prize pool</div>
          <div className="text-base font-bold text-amber-200 tabular-nums">
            {formatCalcMoney(res.prizePool, res.useCents)}
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Places paid</div>
          <div className="text-base font-bold text-slate-100 tabular-nums">{res.rows.length}</div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-400">1st place</div>
          <div className="text-base font-bold text-emerald-300 tabular-nums">
            {res.rows[0] ? `${formatCalcMoney(res.rows[0].amount, res.useCents)} (${res.rows[0].pct.toFixed(1)}%)` : '—'}
          </div>
        </div>
      </div>

      {/* Payout table */}
      <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-[#151921] text-xs text-slate-400">
              <th className="py-2.5 px-3 font-medium">Place</th>
              <th className="py-2.5 px-3 font-medium text-right">Share</th>
              <th className="py-2.5 px-3 font-medium text-right">Payout</th>
              <th className="py-2.5 px-3 font-medium text-right">Buy-ins</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {res.rows.map((row) => (
              <tr key={row.place}>
                <td className="py-2 px-3 text-sm font-semibold text-slate-100 tabular-nums">{ordinal(row.place)}</td>
                <td className="py-2 px-3 text-sm text-slate-300 tabular-nums text-right">{row.pct.toFixed(1)}%</td>
                <td className="py-2 px-3 text-sm font-semibold text-amber-200 tabular-nums text-right">
                  {formatCalcMoney(row.amount, res.useCents)}
                </td>
                <td className="py-2 px-3 text-sm text-slate-400 tabular-nums text-right">
                  {row.buyIns !== null ? `${row.buyIns.toFixed(2)}×` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
