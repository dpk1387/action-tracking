import React, { useMemo, useState } from 'react';
import { Plus, Trash2, RotateCcw } from 'lucide-react';
import { calculateSidePots, formatCalcMoney } from '@/lib/calculators';

const DEFAULT_PLAYERS = [
  { id: 'sp1', name: 'Player 1', committed: '100', folded: false },
  { id: 'sp2', name: 'Player 2', committed: '300', folded: false },
  { id: 'sp3', name: 'Player 3', committed: '550', folded: false },
  { id: 'sp4', name: 'Player 4', committed: '50', folded: true },
];

export default function SidePotsCalculatorPanel() {
  const [rows, setRows] = useState(DEFAULT_PLAYERS);
  const [winners, setWinners] = useState({}); // potId -> string[] of player names

  const result = useMemo(
    () =>
      calculateSidePots(
        rows.map((r) => ({
          id: r.id,
          name: r.name,
          committed: Number(r.committed) || 0,
          folded: r.folded,
        }))
      ),
    [rows]
  );

  const updateRow = (id, field, value) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `Player ${prev.length + 1}`,
        committed: '',
        folded: false,
      },
    ]);
  };

  const removeRow = (id) => {
    setRows((prev) => (prev.length > 2 ? prev.filter((r) => r.id !== id) : prev));
  };

  const clearAll = () => {
    setRows((prev) => prev.map((r) => ({ ...r, committed: '', folded: false })));
    setWinners({});
  };

  const toggleWinner = (potId, playerName) => {
    setWinners((prev) => {
      const cur = prev[potId] || [];
      const next = cur.includes(playerName) ? cur.filter((n) => n !== playerName) : [...cur, playerName];
      return { ...prev, [potId]: next };
    });
  };

  const payouts = useMemo(() => {
    const totals = new Map();
    for (const pot of result.pots) {
      if (pot.isUncalled && pot.eligible.length === 1) {
        const name = pot.eligible[0];
        totals.set(name, (totals.get(name) || 0) + pot.amount);
        continue;
      }
      const chosen = (winners[pot.id] || []).filter((n) => pot.eligible.includes(n));
      if (chosen.length === 0) continue;
      const share = pot.amount / chosen.length;
      for (const name of chosen) {
        totals.set(name, (totals.get(name) || 0) + share);
      }
    }
    return Array.from(totals.entries())
      .map(([name, amount]) => ({ name, amount: Math.round(amount * 100) / 100 }))
      .sort((a, b) => b.amount - a.amount);
  }, [result.pots, winners]);

  return (
    <div className="space-y-5">
      {/* Player contributions */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-200">Player contributions</h3>
            <p className="text-xs text-slate-400 mt-0.5">Total pot: <span className="text-amber-200 font-semibold tabular-nums">{formatCalcMoney(result.totalPot, false)}</span></p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={addRow}
              className="px-3 py-1.5 rounded-lg bg-[#1d2430] hover:bg-[#273142] border border-slate-700 text-xs font-semibold text-slate-100 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={13} /> Add player
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="px-3 py-1.5 rounded-lg bg-[#151921] hover:bg-[#1d2430] border border-slate-800 text-xs font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <RotateCcw size={13} /> Clear
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#151921] text-xs text-slate-400">
                <th className="py-2.5 px-3 font-medium">Player</th>
                <th className="py-2.5 px-3 font-medium">Committed</th>
                <th className="py-2.5 px-3 font-medium text-center w-24">Folded</th>
                <th className="py-2.5 px-3 w-12" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rows.map((row) => (
                <tr key={row.id} className={row.folded ? 'opacity-65' : ''}>
                  <td className="py-2 px-3 min-w-[140px]">
                    <input
                      type="text"
                      value={row.name}
                      onChange={(e) => updateRow(row.id, 'name', e.target.value)}
                      placeholder="Player name"
                      className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/70"
                    />
                  </td>
                  <td className="py-2 px-3 min-w-[120px]">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={row.committed}
                      onChange={(e) => updateRow(row.id, 'committed', e.target.value)}
                      placeholder="0"
                      className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-amber-200 tabular-nums placeholder:text-slate-600 focus:outline-none focus:border-amber-500/70"
                    />
                  </td>
                  <td className="py-2 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={row.folded}
                      onChange={(e) => updateRow(row.id, 'folded', e.target.checked)}
                      className="rounded border-slate-600 bg-[#151921] text-rose-500 focus:ring-rose-500/40 cursor-pointer"
                    />
                  </td>
                  <td className="py-2 px-2 text-right">
                    <button
                      type="button"
                      onClick={() => removeRow(row.id)}
                      disabled={rows.length <= 2}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      title="Remove player"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Side pot breakdown */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold text-slate-200">Pot breakdown (select winner(s) to split)</h3>
        {result.pots.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0e1219] px-4 py-6 text-center text-sm text-slate-400">
            Enter committed chip amounts above to build main and side pots.
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-[#0e1219] divide-y divide-slate-800/70">
            {result.pots.map((pot) => {
              const selected = (winners[pot.id] || []).filter((n) => pot.eligible.includes(n));
              return (
                <div key={pot.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-semibold text-slate-100">{pot.label}</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="font-bold text-amber-200 tabular-nums">{formatCalcMoney(pot.amount, false)}</span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {pot.isUncalled
                        ? `Returned to ${pot.eligible[0]}`
                        : pot.eligible.length === 0
                          ? 'No active players eligible'
                          : `Eligible: ${pot.eligible.join(', ')}`}
                    </div>
                  </div>
                  {!pot.isUncalled && pot.eligible.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {pot.eligible.map((name) => {
                        const isWin = selected.includes(name);
                        return (
                          <button
                            key={name}
                            type="button"
                            onClick={() => toggleWinner(pot.id, name)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors whitespace-nowrap ${
                              isWin
                                ? 'bg-emerald-600 border-emerald-500 text-white'
                                : 'bg-[#151921] border-slate-700 text-slate-300 hover:bg-[#1d2430]'
                            }`}
                          >
                            {name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Awarded totals */}
      {payouts.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-200">Awarded payouts</h3>
          <div className="rounded-xl border border-slate-800 bg-[#0e1219] divide-y divide-slate-800/70">
            {payouts.map((p) => (
              <div key={p.name} className="px-4 py-2.5 flex items-center justify-between text-sm">
                <span className="font-medium text-slate-100">{p.name}</span>
                <span className="font-bold text-emerald-400 tabular-nums">{formatCalcMoney(p.amount, false)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
