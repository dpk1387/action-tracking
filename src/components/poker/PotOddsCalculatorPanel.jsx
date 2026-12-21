import React, { useMemo, useState } from 'react';
import { calculatePotOdds, formatCalcMoney } from '@/lib/calculators';

const DRAW_PRESETS = [
  { label: 'Flush (9)', outs: 9 },
  { label: 'OESD (8)', outs: 8 },
  { label: 'Gutshot (4)', outs: 4 },
  { label: 'Two overcards (6)', outs: 6 },
  { label: 'Set to boat (7)', outs: 7 },
  { label: 'Combo draw (15)', outs: 15 },
];

const QUICK_OUTS_TABLE = [1, 2, 4, 6, 7, 8, 9, 10, 12, 15];

export default function PotOddsCalculatorPanel() {
  const [pot, setPot] = useState('100');
  const [betToCall, setBetToCall] = useState('50');
  const [outs, setOuts] = useState('9');
  const [street, setStreet] = useState('flop_river'); // 'flop_river' | 'flop_turn' | 'turn_river'

  const res = useMemo(
    () =>
      calculatePotOdds({
        pot: Number(pot),
        betToCall: Number(betToCall),
        outs: Number(outs),
        street,
      }),
    [pot, betToCall, outs, street]
  );

  const eqDiff = Math.round((res.exactEquity - res.requiredEquity) * 100) / 100;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-800 bg-[#151921] p-4 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 min-w-[260px]">
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1">
                Current pot (incl. bet)
              </span>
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
              <span className="block text-xs font-medium text-slate-300 mb-1">
                Amount to call
              </span>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={betToCall}
                onChange={(e) => setBetToCall(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1">
                Clean outs
              </span>
              <input
                type="number"
                min="0"
                max="47"
                step="1"
                inputMode="numeric"
                value={outs}
                onChange={(e) => setOuts(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div>
            <div className="text-xs font-medium text-slate-400 mb-1.5">Street horizon</div>
            <div className="inline-flex rounded-lg bg-[#0e1219] p-1 border border-slate-800">
              {[
                { id: 'flop_river', label: 'Flop → River (2 cards)' },
                { id: 'flop_turn', label: 'Flop → Turn (1 card)' },
                { id: 'turn_river', label: 'Turn → River (1 card)' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStreet(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    street === opt.id
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-400 mb-1.5">Common draws</div>
            <div className="flex flex-wrap gap-1.5">
              {DRAW_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setOuts(String(p.outs))}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors whitespace-nowrap ${
                    Number(outs) === p.outs
                      ? 'bg-[#273142] border-slate-600 text-amber-200'
                      : 'bg-[#0e1219] border-slate-800 text-slate-300 hover:bg-[#1d2430]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Results summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Required equity</div>
          <div className="text-base font-bold text-amber-200 tabular-nums">
            {res.requiredEquity.toFixed(2)}%
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Exact hit odds</div>
          <div className="text-base font-bold text-slate-100 tabular-nums">
            {res.exactEquity.toFixed(2)}%
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Pot odds ratio</div>
          <div className="text-base font-bold text-slate-100 tabular-nums">
            {res.betToCall > 0 ? `${res.oddsRatio.toFixed(2)} : 1` : '—'}
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Immediate call EV</div>
          <div className={`text-base font-bold tabular-nums ${res.profitable ? 'text-emerald-400' : 'text-rose-400'}`}>
            {res.ev >= 0 ? '+' : ''}{formatCalcMoney(res.ev)}
          </div>
        </div>
      </div>

      {/* Plain interpretation line */}
      <div className="rounded-xl bg-[#151921] border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="text-slate-200">
          {res.profitable ? (
            <>
              <span className="font-semibold text-emerald-400">Profitable call</span>
              <span className="text-slate-400"> · {eqDiff >= 0 ? '+' : ''}{eqDiff.toFixed(2)}% equity edge over price</span>
            </>
          ) : (
            <>
              <span className="font-semibold text-rose-400">Negative direct EV</span>
              <span className="text-slate-400">
                {' '}· {eqDiff.toFixed(2)}% short
                {res.impliedNeeded !== null && res.impliedNeeded > 0
                  ? ` · need ${formatCalcMoney(res.impliedNeeded)} more on later streets to break even`
                  : ''}
              </span>
            </>
          )}
        </div>
        <div className="text-xs text-slate-400 tabular-nums">
          Rule of {street === 'flop_river' ? '4' : '2'} estimate: {res.ruleEstimate.toFixed(0)}%
        </div>
      </div>

      {/* Outs reference table */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-200">Quick outs reference</h3>
        <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#151921] text-xs text-slate-400">
                <th className="py-2.5 px-3 font-medium">Outs</th>
                <th className="py-2.5 px-3 font-medium text-right">Flop → Turn</th>
                <th className="py-2.5 px-3 font-medium text-right">Turn → River</th>
                <th className="py-2.5 px-3 font-medium text-right">Flop → River</th>
                <th className="py-2.5 px-3 font-medium text-right">Break-even (1 card)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {QUICK_OUTS_TABLE.map((o) => {
                const ft = (o / 47) * 100;
                const tr = (o / 46) * 100;
                const fr = (1 - ((47 - o) / 47) * ((46 - o) / 46)) * 100;
                const ratio = tr > 0 ? (100 - tr) / tr : 0;
                const active = Number(outs) === o;
                return (
                  <tr
                    key={o}
                    onClick={() => setOuts(String(o))}
                    className={`cursor-pointer transition-colors ${active ? 'bg-emerald-950/35' : 'hover:bg-[#151921]/80'}`}
                  >
                    <td className="py-2 px-3 text-sm font-semibold text-slate-100 tabular-nums">{o}</td>
                    <td className="py-2 px-3 text-sm text-slate-300 tabular-nums text-right">{ft.toFixed(1)}%</td>
                    <td className="py-2 px-3 text-sm text-slate-300 tabular-nums text-right">{tr.toFixed(1)}%</td>
                    <td className="py-2 px-3 text-sm font-medium text-amber-200 tabular-nums text-right">{fr.toFixed(1)}%</td>
                    <td className="py-2 px-3 text-sm text-slate-400 tabular-nums text-right">{ratio.toFixed(1)} : 1</td>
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
