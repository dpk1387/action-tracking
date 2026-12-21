import React, { useMemo, useState } from 'react';
import { calculateEvAndMdf, formatCalcMoney } from '@/lib/calculators';

export default function EvMdfCalculatorPanel() {
  const [pot, setPot] = useState('100');
  const [heroBet, setHeroBet] = useState('75');
  const [villainCall, setVillainCall] = useState('75');
  const [foldEquityPct, setFoldEquityPct] = useState('45');
  const [equityWhenCalledPct, setEquityWhenCalledPct] = useState('28');

  const res = useMemo(
    () =>
      calculateEvAndMdf({
        pot: Number(pot),
        heroBet: Number(heroBet),
        villainCall: villainCall === '' ? undefined : Number(villainCall),
        foldEquityPct: Number(foldEquityPct),
        equityWhenCalledPct: Number(equityWhenCalledPct),
      }),
    [pot, heroBet, villainCall, foldEquityPct, equityWhenCalledPct]
  );

  const applyPreset = (betAmt) => {
    const val = String(betAmt);
    setHeroBet(val);
    setVillainCall(val);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-800 bg-[#151921] p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Pot before bet</span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={pot}
              onChange={(e) => setPot(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-amber-200 tabular-nums focus:outline-none focus:border-amber-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Your bet / risk</span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={heroBet}
              onChange={(e) => {
                setHeroBet(e.target.value);
                if (villainCall === heroBet) setVillainCall(e.target.value);
              }}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Villain call</span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={villainCall}
              onChange={(e) => setVillainCall(e.target.value)}
              placeholder="Same as bet"
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Fold equity (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              inputMode="decimal"
              value={foldEquityPct}
              onChange={(e) => setFoldEquityPct(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block col-span-2 sm:col-span-1">
            <span className="block text-xs font-medium text-slate-300 mb-1">Equity if called (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              inputMode="decimal"
              value={equityWhenCalledPct}
              onChange={(e) => setEquityWhenCalledPct(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Play EV</div>
          <div className={`text-base font-bold tabular-nums ${res.profitable ? 'text-emerald-400' : 'text-rose-400'}`}>
            {res.ev >= 0 ? '+' : ''}{formatCalcMoney(res.ev)}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            If called: {res.evWhenCalled >= 0 ? '+' : ''}{formatCalcMoney(res.evWhenCalled)}
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Break-even fold %</div>
          <div className="text-base font-bold text-amber-200 tabular-nums">
            {res.breakevenFoldEq !== null ? `${res.breakevenFoldEq.toFixed(1)}%` : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Pure bluff: {res.pureBluffFoldEq.toFixed(1)}%
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Villain MDF</div>
          <div className="text-base font-bold text-slate-100 tabular-nums">{res.mdf.toFixed(1)}%</div>
          <div className="text-xs text-slate-500 mt-0.5">
            Must continue vs bluff
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Villain price</div>
          <div className="text-base font-bold text-slate-100 tabular-nums">{res.villainReqEq.toFixed(1)}%</div>
          <div className="text-xs text-slate-500 mt-0.5">
            Pot if called: {formatCalcMoney(res.finalPotWhenCalled, false)}
          </div>
        </div>
      </div>

      {/* Bet-size MDF & fold-equity reference table */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-200">Common bet sizings (click row to apply)</h3>
        <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#151921] text-xs text-slate-400">
                <th className="py-2.5 px-3 font-medium">Size</th>
                <th className="py-2.5 px-3 font-medium text-right">Bet amount</th>
                <th className="py-2.5 px-3 font-medium text-right">Bluff break-even</th>
                <th className="py-2.5 px-3 font-medium text-right">MDF</th>
                <th className="py-2.5 px-3 font-medium text-right">Villain equity needed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {res.sizingPresets.map((row) => {
                const active = Math.abs(Number(heroBet) - row.bet) < 0.01;
                return (
                  <tr
                    key={row.pct}
                    onClick={() => applyPreset(row.bet)}
                    className={`cursor-pointer transition-colors ${active ? 'bg-emerald-950/35' : 'hover:bg-[#151921]/80'}`}
                  >
                    <td className="py-2 px-3 text-sm font-semibold text-slate-100 tabular-nums">{row.pct}% pot</td>
                    <td className="py-2 px-3 text-sm text-amber-200 tabular-nums text-right">{formatCalcMoney(row.bet, false)}</td>
                    <td className="py-2 px-3 text-sm text-slate-200 tabular-nums text-right">{row.breakevenFoldEq.toFixed(1)}%</td>
                    <td className="py-2 px-3 text-sm text-slate-200 tabular-nums text-right">{row.mdf.toFixed(1)}%</td>
                    <td className="py-2 px-3 text-sm text-slate-400 tabular-nums text-right">{row.villainReqEq.toFixed(1)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
