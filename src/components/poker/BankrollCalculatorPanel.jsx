import React, { useMemo, useState } from 'react';
import { calculateBankrollAndRor, formatCalcMoney } from '@/lib/calculators';

export default function BankrollCalculatorPanel() {
  const [mode, setMode] = useState('cash'); // 'cash' | 'tournament'
  const [bankroll, setBankroll] = useState('6000');
  const [bbValue, setBbValue] = useState('2');
  const [winrateBb100, setWinrateBb100] = useState('6');
  const [stdDevBb100, setStdDevBb100] = useState('85');
  const [buyInBb, setBuyInBb] = useState('100');
  const [handsPerHour, setHandsPerHour] = useState('30');
  const [sampleHands, setSampleHands] = useState('10000');
  const [tourneyBuyIn, setTourneyBuyIn] = useState('50');
  const [tourneyRoiPct, setTourneyRoiPct] = useState('15');

  const res = useMemo(
    () =>
      calculateBankrollAndRor({
        mode,
        bankroll: Number(bankroll),
        bbValue: Number(bbValue),
        winrateBb100: Number(winrateBb100),
        stdDevBb100: Number(stdDevBb100),
        buyInBb: Number(buyInBb),
        handsPerHour: Number(handsPerHour),
        sampleHands: Number(sampleHands),
        tourneyBuyIn: Number(tourneyBuyIn),
        tourneyRoiPct: Number(tourneyRoiPct),
      }),
    [mode, bankroll, bbValue, winrateBb100, stdDevBb100, buyInBb, handsPerHour, sampleHands, tourneyBuyIn, tourneyRoiPct]
  );

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-800 bg-[#151921] p-4 space-y-4">
        <div>
          <div className="text-xs font-medium text-slate-400 mb-1.5">Game format</div>
          <div className="inline-flex rounded-lg bg-[#0e1219] p-1 border border-slate-800">
            {[
              { id: 'cash', label: 'Cash game' },
              { id: 'tournament', label: 'Tournament' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  mode === opt.id ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {mode === 'cash' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1">Bankroll ($)</span>
              <input
                type="number"
                min="0"
                step="any"
                value={bankroll}
                onChange={(e) => setBankroll(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-amber-200 tabular-nums focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1">Big blind ($)</span>
              <input
                type="number"
                min="0.01"
                step="any"
                value={bbValue}
                onChange={(e) => setBbValue(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1">Winrate (BB/100)</span>
              <input
                type="number"
                step="0.5"
                value={winrateBb100}
                onChange={(e) => setWinrateBb100(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1">Std dev (BB/100)</span>
              <input
                type="number"
                min="1"
                step="1"
                value={stdDevBb100}
                onChange={(e) => setStdDevBb100(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1">Buy-in size (BB)</span>
              <input
                type="number"
                min="10"
                step="10"
                value={buyInBb}
                onChange={(e) => setBuyInBb(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1">Hands / hour</span>
              <input
                type="number"
                min="1"
                step="5"
                value={handsPerHour}
                onChange={(e) => setHandsPerHour(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block col-span-2 sm:col-span-1">
              <span className="block text-xs font-medium text-slate-300 mb-1">Variance sample (hands)</span>
              <input
                type="number"
                min="100"
                step="1000"
                value={sampleHands}
                onChange={(e) => setSampleHands(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </label>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1">Bankroll ($)</span>
              <input
                type="number"
                min="0"
                step="any"
                value={bankroll}
                onChange={(e) => setBankroll(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-amber-200 tabular-nums focus:outline-none focus:border-amber-500"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1">Avg buy-in ($)</span>
              <input
                type="number"
                min="1"
                step="any"
                value={tourneyBuyIn}
                onChange={(e) => setTourneyBuyIn(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1">Expected ROI (%)</span>
              <input
                type="number"
                step="1"
                value={tourneyRoiPct}
                onChange={(e) => setTourneyRoiPct(e.target.value)}
                className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </label>
          </div>
        )}
      </div>

      {res.mode === 'cash' ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
              <div className="text-xs text-slate-400">Risk of ruin</div>
              <div className={`text-base font-bold tabular-nums ${res.rorPct <= 5 ? 'text-emerald-400' : res.rorPct <= 15 ? 'text-amber-300' : 'text-rose-400'}`}>
                {res.rorPct.toFixed(2)}%
              </div>
            </div>
            <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
              <div className="text-xs text-slate-400">Buy-ins rolled</div>
              <div className="text-base font-bold text-slate-100 tabular-nums">{res.buyIns.toFixed(1)}</div>
              <div className="text-xs text-slate-500 mt-0.5">{res.bankrollBb.toLocaleString('en-US')} BB</div>
            </div>
            <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
              <div className="text-xs text-slate-400">Hourly EV</div>
              <div className={`text-base font-bold tabular-nums ${res.hourlyDollars >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                {res.hourlyDollars >= 0 ? '+' : ''}{formatCalcMoney(res.hourlyDollars)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">{res.hourlyBb.toFixed(2)} BB/hr</div>
            </div>
            <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
              <div className="text-xs text-slate-400">Sample EV ({Number(sampleHands).toLocaleString('en-US')})</div>
              <div className="text-base font-bold text-amber-200 tabular-nums">
                {res.sampleEvDollars >= 0 ? '+' : ''}{formatCalcMoney(res.sampleEvDollars, false)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                ±1 SD: {formatCalcMoney(res.sampleLow1Sd, false)} to {formatCalcMoney(res.sampleHigh1Sd, false)}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-200">Recommended bankroll targets</h3>
            <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#151921] text-xs text-slate-400">
                    <th className="py-2.5 px-3 font-medium">Target RoR</th>
                    <th className="py-2.5 px-3 font-medium text-right">Bankroll ($)</th>
                    <th className="py-2.5 px-3 font-medium text-right">Buy-ins</th>
                    <th className="py-2.5 px-3 font-medium text-right">Big blinds</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {res.recommended.map((row) => (
                    <tr key={row.ror}>
                      <td className="py-2 px-3 text-sm font-semibold text-slate-100 tabular-nums">{row.ror}%</td>
                      <td className="py-2 px-3 text-sm font-medium text-amber-200 tabular-nums text-right">
                        {row.dollars !== null ? formatCalcMoney(row.dollars, false) : 'Needs +EV winrate'}
                      </td>
                      <td className="py-2 px-3 text-sm text-slate-300 tabular-nums text-right">
                        {row.buyIns !== null ? row.buyIns.toFixed(1) : '—'}
                      </td>
                      <td className="py-2 px-3 text-sm text-slate-400 tabular-nums text-right">
                        {row.bb !== null ? row.bb.toLocaleString('en-US') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
            <div className="text-xs text-slate-400">Buy-ins rolled</div>
            <div className="text-base font-bold text-slate-100 tabular-nums">{res.buyIns.toFixed(1)}</div>
          </div>
          <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
            <div className="text-xs text-slate-400">EV / tournament</div>
            <div className={`text-base font-bold tabular-nums ${res.evPerTourney >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {res.evPerTourney >= 0 ? '+' : ''}{formatCalcMoney(res.evPerTourney)}
            </div>
          </div>
          <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
            <div className="text-xs text-slate-400">Recommended</div>
            <div className="text-base font-bold text-amber-200 tabular-nums">
              {res.recommendedBuyIns > 0 ? `${res.recommendedBuyIns} BIs (${formatCalcMoney(res.recommendedBankroll, false)})` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
            <div className="text-xs text-slate-400">Status</div>
            <div className="text-sm font-semibold text-slate-100 mt-0.5">{res.health}</div>
          </div>
        </div>
      )}
    </div>
  );
}
