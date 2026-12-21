import React, { useMemo, useState } from 'react';
import { generateBlindStructure } from '@/lib/calculators';

function formatElapsed(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

export default function BlindStructureCalculatorPanel() {
  const [startingStack, setStartingStack] = useState('10000');
  const [players, setPlayers] = useState('9');
  const [targetMinutes, setTargetMinutes] = useState('180');
  const [levelMinutes, setLevelMinutes] = useState('15');
  const [startSb, setStartSb] = useState('25');
  const [startBb, setStartBb] = useState('50');
  const [pace, setPace] = useState('balanced'); // 'deep' | 'balanced' | 'turbo'
  const [breakEveryLevels, setBreakEveryLevels] = useState('4');
  const [breakMinutes, setBreakMinutes] = useState('10');
  const [hasBbAnte, setHasBbAnte] = useState(true);

  const schedule = useMemo(
    () =>
      generateBlindStructure({
        startingStack: Number(startingStack),
        players: Number(players),
        targetMinutes: Number(targetMinutes),
        levelMinutes: Number(levelMinutes),
        startSb: Number(startSb),
        startBb: Number(startBb),
        pace,
        hasBbAnte,
        breakEveryLevels: Number(breakEveryLevels),
        breakMinutes: Number(breakMinutes),
      }),
    [startingStack, players, targetMinutes, levelMinutes, startSb, startBb, pace, hasBbAnte, breakEveryLevels, breakMinutes]
  );

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-800 bg-[#151921] p-4 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-400 mb-1.5">Structure pace</div>
            <div className="inline-flex rounded-lg bg-[#0e1219] p-1 border border-slate-800">
              {[
                { id: 'deep', label: 'Deep' },
                { id: 'balanced', label: 'Balanced' },
                { id: 'turbo', label: 'Turbo' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPace(opt.id)}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    pace === opt.id
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 cursor-pointer select-none pb-1.5">
            <input
              type="checkbox"
              checked={hasBbAnte}
              onChange={(e) => setHasBbAnte(e.target.checked)}
              className="rounded border-slate-600 bg-[#0e1219] text-emerald-500 focus:ring-emerald-500/40"
            />
            Big blind ante (starts Level 2)
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Starting stack</span>
            <input
              type="number"
              min="1"
              step="any"
              value={startingStack}
              onChange={(e) => setStartingStack(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Players</span>
            <input
              type="number"
              min="2"
              step="1"
              value={players}
              onChange={(e) => setPlayers(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Target length (min)</span>
            <input
              type="number"
              min="30"
              step="15"
              value={targetMinutes}
              onChange={(e) => setTargetMinutes(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Level length (min)</span>
            <input
              type="number"
              min="5"
              step="1"
              value={levelMinutes}
              onChange={(e) => setLevelMinutes(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Starting SB</span>
            <input
              type="number"
              min="1"
              step="any"
              value={startSb}
              onChange={(e) => setStartSb(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Starting BB</span>
            <input
              type="number"
              min="1"
              step="any"
              value={startBb}
              onChange={(e) => setStartBb(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Break every (lvls)</span>
            <input
              type="number"
              min="0"
              step="1"
              value={breakEveryLevels}
              onChange={(e) => setBreakEveryLevels(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">Break length (min)</span>
            <input
              type="number"
              min="0"
              step="1"
              value={breakMinutes}
              onChange={(e) => setBreakMinutes(e.target.value)}
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Levels</div>
          <div className="text-base font-bold text-slate-100 tabular-nums">{schedule.levelCount}</div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Total duration</div>
          <div className="text-base font-bold text-amber-200 tabular-nums">{formatElapsed(schedule.totalMinutes)}</div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Starting depth</div>
          <div className="text-base font-bold text-emerald-300 tabular-nums">{schedule.startingBbDepth} BB</div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Avg jump / level</div>
          <div className="text-base font-bold text-slate-100 tabular-nums">{schedule.avgMultiplier}×</div>
        </div>
      </div>

      {/* Schedule table */}
      <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-[#151921] text-xs text-slate-400">
              <th className="py-2.5 px-3 font-medium">Level</th>
              <th className="py-2.5 px-3 font-medium">Blinds (SB / BB)</th>
              <th className="py-2.5 px-3 font-medium text-right">BB Ante</th>
              <th className="py-2.5 px-3 font-medium text-right">Start stack (BB)</th>
              <th className="py-2.5 px-3 font-medium text-right">Clock</th>
              <th className="py-2.5 px-3 font-medium text-right">Length</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {schedule.rows.map((row, idx) =>
              row.type === 'break' ? (
                <tr key={`brk_${idx}`} className="bg-[#151921]/70 text-amber-200/90">
                  <td colSpan={4} className="py-2 px-3 text-xs font-medium">
                    Break
                  </td>
                  <td className="py-2 px-3 text-xs tabular-nums text-right text-slate-400">
                    {formatElapsed(row.startMin)} – {formatElapsed(row.endMin)}
                  </td>
                  <td className="py-2 px-3 text-xs tabular-nums text-right">{row.minutes}m</td>
                </tr>
              ) : (
                <tr key={`lvl_${row.level}`}>
                  <td className="py-2 px-3 text-sm font-semibold text-slate-300 tabular-nums">{row.level}</td>
                  <td className="py-2 px-3 text-sm font-semibold text-amber-200 tabular-nums whitespace-nowrap">
                    {row.sb.toLocaleString('en-US')} / {row.bb.toLocaleString('en-US')}
                  </td>
                  <td className="py-2 px-3 text-sm text-slate-300 tabular-nums text-right">
                    {row.ante > 0 ? row.ante.toLocaleString('en-US') : '—'}
                  </td>
                  <td className="py-2 px-3 text-sm text-slate-300 tabular-nums text-right">
                    {row.startStackBb.toFixed(1)}
                  </td>
                  <td className="py-2 px-3 text-sm text-slate-400 tabular-nums text-right whitespace-nowrap">
                    {formatElapsed(row.startMin)} – {formatElapsed(row.endMin)}
                  </td>
                  <td className="py-2 px-3 text-sm text-slate-400 tabular-nums text-right">{row.minutes}m</td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
