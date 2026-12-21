import React, { useMemo, useState } from 'react';
import { calculateRakeAndTip } from '@/lib/toolsMath';

const PRESETS = [
  { label: 'Home ($0)', bigBlind: 1, rakePct: 0, rakeCap: 0, avgPot: 40, tipPerWin: 0, timeRakePerHour: 0, handsPerHour: 28, winHandFreqPct: 11, preRakeBb100: 12 },
  { label: '1/2 Live (10%/$5)', bigBlind: 2, rakePct: 10, rakeCap: 5, avgPot: 80, tipPerWin: 1, timeRakePerHour: 0, handsPerHour: 28, winHandFreqPct: 11, preRakeBb100: 14 },
  { label: '2/5 Live (10%/$5)', bigBlind: 5, rakePct: 10, rakeCap: 5, avgPot: 160, tipPerWin: 2, timeRakePerHour: 0, handsPerHour: 30, winHandFreqPct: 11, preRakeBb100: 12 },
  { label: '5/10 Time ($14/hr)', bigBlind: 10, rakePct: 0, rakeCap: 0, avgPot: 350, tipPerWin: 2, timeRakePerHour: 14, handsPerHour: 30, winHandFreqPct: 11, preRakeBb100: 10 },
  { label: 'Online (5%/$3)', bigBlind: 2, rakePct: 5, rakeCap: 3, avgPot: 50, tipPerWin: 0, timeRakePerHour: 0, handsPerHour: 75, winHandFreqPct: 11, preRakeBb100: 8 },
];

function fmtMoney(v) {
  const abs = Math.abs(v);
  const s = abs >= 100 ? abs.toFixed(0) : abs.toFixed(2);
  return `${v < 0 ? '-' : ''}$${s}`;
}

export default function RakeTipToolPanel() {
  const [bigBlind, setBigBlind] = useState(2);
  const [rakePct, setRakePct] = useState(10);
  const [rakeCap, setRakeCap] = useState(5);
  const [avgPot, setAvgPot] = useState(80);
  const [tipPerWin, setTipPerWin] = useState(1);
  const [timeRakePerHour, setTimeRakePerHour] = useState(0);
  const [handsPerHour, setHandsPerHour] = useState(28);
  const [winHandFreqPct, setWinHandFreqPct] = useState(11);
  const [preRakeBb100, setPreRakeBb100] = useState(14);

  const res = useMemo(
    () =>
      calculateRakeAndTip({
        bigBlind,
        rakePct,
        rakeCap,
        avgPot,
        tipPerWin,
        timeRakePerHour,
        handsPerHour,
        winHandFreqPct,
        preRakeBb100,
      }),
    [bigBlind, rakePct, rakeCap, avgPot, tipPerWin, timeRakePerHour, handsPerHour, winHandFreqPct, preRakeBb100]
  );

  const applyPreset = (p) => {
    setBigBlind(p.bigBlind);
    setRakePct(p.rakePct);
    setRakeCap(p.rakeCap);
    setAvgPot(p.avgPot);
    setTipPerWin(p.tipPerWin);
    setTimeRakePerHour(p.timeRakePerHour);
    setHandsPerHour(p.handsPerHour);
    setWinHandFreqPct(p.winHandFreqPct);
    setPreRakeBb100(p.preRakeBb100);
  };

  const fields = [
    { label: 'Big Blind ($)', value: bigBlind, setter: setBigBlind, step: 0.5, min: 0.1 },
    { label: 'Pot Rake (%)', value: rakePct, setter: setRakePct, step: 0.5, min: 0 },
    { label: 'Rake Cap ($)', value: rakeCap, setter: setRakeCap, step: 1, min: 0 },
    { label: 'Avg Won Pot ($)', value: avgPot, setter: setAvgPot, step: 5, min: 0 },
    { label: 'Tip / Won Hand ($)', value: tipPerWin, setter: setTipPerWin, step: 0.5, min: 0 },
    { label: 'Time Rake ($/hr)', value: timeRakePerHour, setter: setTimeRakePerHour, step: 1, min: 0 },
    { label: 'Hands / Hour', value: handsPerHour, setter: setHandsPerHour, step: 1, min: 1 },
    { label: 'Hands Won (%)', value: winHandFreqPct, setter: setWinHandFreqPct, step: 0.5, min: 0 },
    { label: 'Pre-Rake Winrate (BB/100)', value: preRakeBb100, setter: setPreRakeBb100, step: 1, min: -50 },
  ];

  return (
    <div className="space-y-5">
      {/* Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-400 mr-1">Presets:</span>
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => applyPreset(p)}
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[#121417] hover:bg-[#252a32] border border-[#2a2f37] text-slate-300 cursor-pointer transition-colors whitespace-nowrap"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Inputs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {fields.map((f) => (
          <label key={f.label} className="rounded-xl border border-[#2a2f37] bg-[#121417] px-3 py-2.5 block">
            <span className="block text-[11px] text-slate-400 mb-1">{f.label}</span>
            <input
              type="number"
              step={f.step}
              min={f.min}
              value={f.value}
              onChange={(e) => f.setter(e.target.value === '' ? 0 : Number(e.target.value))}
              className="w-full bg-transparent text-white font-mono text-sm font-bold focus:outline-none tabular-nums"
            />
          </label>
        ))}
      </div>

      {/* Primary KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#2a2f37] bg-[#121417] p-3.5">
          <div className="text-[11px] text-slate-400">Net Winrate</div>
          <div className={`text-xl font-mono font-bold mt-1 tabular-nums ${res.postRakeHourly >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {fmtMoney(res.postRakeHourly)}/hr
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            {res.postRakeBb100 >= 0 ? '+' : ''}{res.postRakeBb100.toFixed(1)} BB/100
          </div>
        </div>

        <div className="rounded-xl border border-[#2a2f37] bg-[#121417] p-3.5">
          <div className="text-[11px] text-slate-400">Total Drop Paid</div>
          <div className="text-xl font-mono font-bold text-rose-400 mt-1 tabular-nums">
            -{fmtMoney(res.totalDropPerHour)}/hr
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            -{res.totalImpactBb100.toFixed(1)} BB/100
          </div>
        </div>

        <div className="rounded-xl border border-[#2a2f37] bg-[#121417] p-3.5">
          <div className="text-[11px] text-slate-400">Rake vs Tips</div>
          <div className="text-sm font-mono font-bold text-white mt-1.5 tabular-nums">
            {fmtMoney(res.rakePerHour + res.timeRakePerHour)} rake
          </div>
          <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-1">
            {fmtMoney(res.tipPerHour)} tips / hr
          </div>
        </div>

        <div className="rounded-xl border border-[#2a2f37] bg-[#121417] p-3.5">
          <div className="text-[11px] text-slate-400">Break-Even Needed</div>
          <div className="text-xl font-mono font-bold text-amber-300 mt-1 tabular-nums">
            +{res.breakEvenPreBb100.toFixed(1)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">pre-rake BB/100</div>
        </div>
      </div>

      {/* Structure comparison table */}
      <div className="rounded-xl border border-[#2a2f37] bg-[#121417] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#2a2f37] flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">Rake Structure Comparison</span>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums">
            {fmtMoney(bigBlind)} BB · {handsPerHour} h/hr · {fmtMoney(avgPot)} avg pot · {fmtMoney(tipPerWin)} tip
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#0e1219] text-slate-400 border-b border-[#2a2f37]">
              <tr>
                <th className="text-left font-medium px-4 py-2">Structure</th>
                <th className="text-right font-medium px-4 py-2">Drop / hr</th>
                <th className="text-right font-medium px-4 py-2">Impact (BB/100)</th>
                <th className="text-right font-medium px-4 py-2">Net BB/100</th>
                <th className="text-right font-medium px-4 py-2">Net $/hr</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222730]">
              {res.comparison.map((row) => (
                <tr key={row.label} className="hover:bg-[#1a1d22]">
                  <td className="px-4 py-2 font-medium text-slate-200">{row.label}</td>
                  <td className="px-4 py-2 text-right font-mono text-rose-300 tabular-nums">
                    -{fmtMoney(row.dropPerHour)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-slate-400 tabular-nums">
                    -{row.impactBb100.toFixed(1)}
                  </td>
                  <td className={`px-4 py-2 text-right font-mono font-semibold tabular-nums ${row.netBb100 >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {row.netBb100 >= 0 ? '+' : ''}{row.netBb100.toFixed(1)}
                  </td>
                  <td className={`px-4 py-2 text-right font-mono font-bold tabular-nums ${row.netHourly >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {fmtMoney(row.netHourly)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
