import React, { useMemo, useState } from 'react';
import { calculateSprAndSizing, formatCalcMoney } from '@/lib/calculators';

const SPR_GUIDE = [
  { range: '0 – 3', label: 'Short / Committed', note: 'Top pair and strong draws generally play for stacks.' },
  { range: '3 – 6', label: 'Medium', note: 'Overpairs and top pair top kicker are often comfortable committing.' },
  { range: '6 – 13', label: 'Standard', note: 'Implied odds grow; one-pair hands need more pot control.' },
  { range: '13+', label: 'Deep', note: 'Nut potential (sets, suited connectors, suited aces) dominates.' },
];

export default function SprSizingCalculatorPanel() {
  const [effectiveStack, setEffectiveStack] = useState('200');
  const [pot, setPot] = useState('20');
  const [smallBlind, setSmallBlind] = useState('1');
  const [bigBlind, setBigBlind] = useState('2');
  const [ante, setAnte] = useState('0');
  const [anteType, setAnteType] = useState('bb');
  const [players, setPlayers] = useState('6');
  const [streets, setStreets] = useState(3);

  const res = useMemo(
    () =>
      calculateSprAndSizing({
        effectiveStack: Number(effectiveStack),
        pot: Number(pot),
        smallBlind: Number(smallBlind),
        bigBlind: Number(bigBlind),
        ante: Number(ante),
        anteType,
        players: Number(players),
      }),
    [effectiveStack, pot, smallBlind, bigBlind, ante, anteType, players]
  );

  const activePlan = res.plans[streets] || res.plans[3];

  const mZoneColor =
    res.mZone === 'Red'
      ? 'text-rose-400'
      : res.mZone === 'Orange'
        ? 'text-orange-400'
        : res.mZone === 'Yellow'
          ? 'text-amber-300'
          : 'text-emerald-400';

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-800 bg-[#151921] p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Effective stack</span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={effectiveStack}
              onChange={(e) => setEffectiveStack(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Current pot</span>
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
            <span className="block text-xs font-medium text-slate-300 mb-1">Small blind</span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={smallBlind}
              onChange={(e) => setSmallBlind(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Big blind</span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={bigBlind}
              onChange={(e) => setBigBlind(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block w-28">
              <span className="block text-xs font-medium text-slate-300 mb-1">Ante</span>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={ante}
                onChange={(e) => setAnte(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </label>
            <div>
              <div className="text-xs font-medium text-slate-400 mb-1.5">Ante format</div>
              <div className="inline-flex rounded-lg bg-[#0e1219] p-1 border border-slate-800">
                {[
                  { id: 'bb', label: 'BB ante' },
                  { id: 'perPlayer', label: 'Per player' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAnteType(opt.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      anteType === opt.id ? 'bg-[#273142] text-amber-200' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            {anteType === 'perPlayer' && (
              <label className="block w-24">
                <span className="block text-xs font-medium text-slate-300 mb-1">Players</span>
                <input
                  type="number"
                  min="2"
                  max="10"
                  step="1"
                  value={players}
                  onChange={(e) => setPlayers(e.target.value)}
                  className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
                />
              </label>
            )}
          </div>

          <div>
            <div className="text-xs font-medium text-slate-400 mb-1.5">Streets left to stack off</div>
            <div className="inline-flex rounded-lg bg-[#0e1219] p-1 border border-slate-800">
              {[1, 2, 3].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStreets(k)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    streets === k ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {k} {k === 1 ? 'street' : 'streets'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">SPR</div>
          <div className="text-base font-bold text-amber-200 tabular-nums">{res.spr.toFixed(2)}</div>
          <div className="text-xs text-slate-500 mt-0.5">{res.sprZone}</div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Effective depth</div>
          <div className="text-base font-bold text-slate-100 tabular-nums">{res.bbDepth.toFixed(1)} BB</div>
          <div className="text-xs text-slate-500 mt-0.5">Orbit: {formatCalcMoney(res.orbitCost, false)}</div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">M-ratio</div>
          <div className={`text-base font-bold tabular-nums ${mZoneColor}`}>{res.mRatio.toFixed(1)}</div>
          <div className="text-xs text-slate-500 mt-0.5">{res.mZone} zone</div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Geometric sizing</div>
          <div className="text-base font-bold text-emerald-300 tabular-nums">{activePlan.pct.toFixed(1)}% pot</div>
          <div className="text-xs text-slate-500 mt-0.5">All-in across {streets}</div>
        </div>
      </div>

      {/* Geometric bet plan table */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-200">
          Geometric all-in plan ({streets} {streets === 1 ? 'street' : 'streets'})
        </h3>
        <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#151921] text-xs text-slate-400">
                <th className="py-2.5 px-3 font-medium">Street</th>
                <th className="py-2.5 px-3 font-medium text-right">Pot before</th>
                <th className="py-2.5 px-3 font-medium text-right">Bet size</th>
                <th className="py-2.5 px-3 font-medium text-right">Pot after call</th>
                <th className="py-2.5 px-3 font-medium text-right">Stack left</th>
                <th className="py-2.5 px-3 font-medium text-right">Next SPR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {activePlan.rows.map((r) => (
                <tr key={r.street}>
                  <td className="py-2.5 px-3 text-sm font-semibold text-slate-100">{r.street}</td>
                  <td className="py-2.5 px-3 text-sm text-slate-300 tabular-nums text-right">{formatCalcMoney(r.potBefore, false)}</td>
                  <td className="py-2.5 px-3 text-sm font-semibold text-amber-200 tabular-nums text-right">{formatCalcMoney(r.betSize, false)}</td>
                  <td className="py-2.5 px-3 text-sm text-slate-200 tabular-nums text-right">{formatCalcMoney(r.potAfter, false)}</td>
                  <td className="py-2.5 px-3 text-sm text-slate-300 tabular-nums text-right">{formatCalcMoney(r.stackLeft, false)}</td>
                  <td className="py-2.5 px-3 text-sm text-slate-400 tabular-nums text-right">{r.sprAfter.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SPR guide */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-200">SPR commitment guide</h3>
        <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <tbody className="divide-y divide-slate-800/70">
              {SPR_GUIDE.map((g) => (
                <tr key={g.range}>
                  <td className="py-2 px-3 text-sm font-semibold text-amber-200 tabular-nums whitespace-nowrap w-24">{g.range}</td>
                  <td className="py-2 px-3 text-sm font-medium text-slate-100 whitespace-nowrap w-40">{g.label}</td>
                  <td className="py-2 px-3 text-xs sm:text-sm text-slate-400">{g.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
