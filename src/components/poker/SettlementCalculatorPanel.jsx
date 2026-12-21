import React, { useMemo, useState } from 'react';
import { Plus, Trash2, RotateCcw, Copy, Check, ArrowRight, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { calculateSettlement, formatCalcMoney } from '@/lib/calculators';

const DEFAULT_PLAYERS = [
  { id: 'p1', name: 'Player 1', buyIn: '100', cashOut: '240' },
  { id: 'p2', name: 'Player 2', buyIn: '100', cashOut: '65' },
  { id: 'p3', name: 'Player 3', buyIn: '100', cashOut: '130' },
  { id: 'p4', name: 'Player 4', buyIn: '150', cashOut: '15' },
];

export default function SettlementCalculatorPanel() {
  const [rows, setRows] = useState(DEFAULT_PLAYERS);
  const [copied, setCopied] = useState(false);

  const result = useMemo(
    () =>
      calculateSettlement(
        rows.map((r) => ({
          name: r.name,
          buyIn: Number(r.buyIn) || 0,
          cashOut: Number(r.cashOut) || 0,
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
        id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `Player ${prev.length + 1}`,
        buyIn: '',
        cashOut: '',
      },
    ]);
  };

  const removeRow = (id) => {
    setRows((prev) => (prev.length > 2 ? prev.filter((r) => r.id !== id) : prev));
  };

  const clearAmounts = () => {
    setRows((prev) => prev.map((r) => ({ ...r, buyIn: '', cashOut: '' })));
  };

  const copySummary = async () => {
    if (result.transfers.length === 0) return;
    const lines = [
      'Home Game Settlement',
      `Buy-ins: ${formatCalcMoney(result.totalBuyIn)} | Cash-outs: ${formatCalcMoney(result.totalCashOut)}`,
      '',
      ...result.transfers.map((t) => `${t.from} -> ${t.to}: ${formatCalcMoney(t.amount)}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Total buy-ins</div>
          <div className="text-base font-bold text-slate-100 tabular-nums">
            {formatCalcMoney(result.totalBuyIn)}
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Total cash-outs</div>
          <div className="text-base font-bold text-amber-200 tabular-nums">
            {formatCalcMoney(result.totalCashOut)}
          </div>
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Table balance</div>
          {result.balanced ? (
            <div className="text-sm font-semibold text-emerald-400 flex items-center gap-1.5 mt-0.5">
              <CheckCircle2 size={15} /> Balanced
            </div>
          ) : (
            <div className="text-sm font-semibold text-amber-400 flex items-center gap-1.5 mt-0.5 tabular-nums">
              <AlertTriangle size={15} /> {result.discrepancy > 0 ? '+' : ''}{formatCalcMoney(result.discrepancy)}
            </div>
          )}
        </div>
        <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
          <div className="text-xs text-slate-400">Transfers needed</div>
          <div className="text-base font-bold text-emerald-300 tabular-nums">
            {result.transfers.length}
          </div>
        </div>
      </div>

      {/* Player ledger */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-200">Player buy-ins &amp; cash-outs</h3>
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
              onClick={clearAmounts}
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
                <th className="py-2.5 px-3 font-medium">Buy-in</th>
                <th className="py-2.5 px-3 font-medium">Cash-out</th>
                <th className="py-2.5 px-3 font-medium text-right">Net</th>
                <th className="py-2.5 px-3 w-12" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rows.map((row) => {
                const net = (Number(row.cashOut) || 0) - (Number(row.buyIn) || 0);
                const netCls =
                  Math.abs(net) < 0.005 ? 'text-slate-400' : net > 0 ? 'text-emerald-400' : 'text-rose-400';
                return (
                  <tr key={row.id}>
                    <td className="py-2 px-3 min-w-[140px]">
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) => updateRow(row.id, 'name', e.target.value)}
                        placeholder="Player name"
                        className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/70"
                      />
                    </td>
                    <td className="py-2 px-3 min-w-[110px]">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={row.buyIn}
                        onChange={(e) => updateRow(row.id, 'buyIn', e.target.value)}
                        placeholder="0.00"
                        className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-slate-100 tabular-nums placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/70"
                      />
                    </td>
                    <td className="py-2 px-3 min-w-[110px]">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={row.cashOut}
                        onChange={(e) => updateRow(row.id, 'cashOut', e.target.value)}
                        placeholder="0.00"
                        className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-amber-200 tabular-nums placeholder:text-slate-600 focus:outline-none focus:border-amber-500/70"
                      />
                    </td>
                    <td className={`py-2 px-3 text-sm font-semibold tabular-nums text-right whitespace-nowrap ${netCls}`}>
                      {net > 0.004 ? '+' : ''}{formatCalcMoney(net)}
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
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Minimum transfers */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-200">Who pays whom (minimum transfers)</h3>
          {result.transfers.length > 0 && (
            <button
              type="button"
              onClick={copySummary}
              className="px-3 py-1.5 rounded-lg bg-[#1d2430] hover:bg-[#273142] border border-slate-700 text-xs font-semibold text-slate-100 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy summary'}
            </button>
          )}
        </div>

        {!result.balanced && (
          <p className="text-xs text-amber-400">
            Table totals differ by {formatCalcMoney(Math.abs(result.discrepancy))}. Transfers below settle the recorded amounts.
          </p>
        )}

        <div className="rounded-xl border border-slate-800 bg-[#0e1219] divide-y divide-slate-800/70">
          {result.transfers.length === 0 ? (
            <div className="px-4 py-6 text-sm text-slate-400 text-center">
              Everyone is even or no amounts have been entered yet.
            </div>
          ) : (
            result.transfers.map((t, i) => (
              <div key={`${t.from}_${t.to}_${i}`} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sm min-w-0">
                  <span className="font-medium text-rose-300 truncate">{t.from}</span>
                  <ArrowRight size={14} className="text-slate-500 shrink-0" />
                  <span className="font-medium text-emerald-300 truncate">{t.to}</span>
                </div>
                <div className="text-sm font-bold text-amber-200 tabular-nums whitespace-nowrap">
                  {formatCalcMoney(t.amount)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
