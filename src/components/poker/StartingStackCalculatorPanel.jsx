import React, { useMemo, useState } from 'react';
import { Plus, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { calculateStartingStack, CHIP_COLOR_DEFS, matchChipColorDef } from '@/lib/calculators';

const DEFAULT_DENOMS = [
  { id: 'd1', value: '25', count: '100' },
  { id: 'd2', value: '100', count: '100' },
  { id: 'd3', value: '500', count: '100' },
  { id: 'd4', value: '1000', count: '100' },
  { id: 'd5', value: '5000', count: '50' },
];

const DEFAULT_COLORS = [
  { id: 'c1', color: 'White', count: '100' },
  { id: 'c2', color: 'Red', count: '100' },
  { id: 'c3', color: 'Green', count: '100' },
  { id: 'c4', color: 'Black', count: '100' },
  { id: 'c5', color: 'Purple', count: '50' },
];

function formatChipValue(val) {
  const num = Number(val) || 0;
  if (Math.abs(num - Math.round(num)) < 0.005) {
    return Math.round(num).toLocaleString('en-US');
  }
  return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function sourceTag(source) {
  if (source === 'scaled_1000') return '×1,000';
  if (source === 'scaled_1000000') return '×1M';
  if (source === 'scaled_div_1000') return '÷1,000';
  if (source === 'alternate' || source === 'alternate_scaled') return 'alt';
  if (source === 'fallback') return 'auto';
  return null;
}

export default function StartingStackCalculatorPanel() {
  const [mode, setMode] = useState('denominations'); // 'denominations' | 'blank'
  const [players, setPlayers] = useState('6');
  const [startingStack, setStartingStack] = useState('10000');
  const [smallBlind, setSmallBlind] = useState('25');
  const [bigBlind, setBigBlind] = useState('50');
  const [density, setDensity] = useState('balanced'); // 'fewer' | 'balanced' | 'more'
  const [denominations, setDenominations] = useState(DEFAULT_DENOMS);
  const [colorChips, setColorChips] = useState(DEFAULT_COLORS);

  const result = useMemo(
    () =>
      calculateStartingStack({
        mode,
        players: Number(players),
        startingStack: Number(startingStack),
        smallBlind: smallBlind === '' ? 0 : Number(smallBlind),
        bigBlind: bigBlind === '' ? 0 : Number(bigBlind),
        density,
        denominations: denominations.map((d) => ({
          value: Number(d.value),
          count: Number(d.count),
        })),
        colorChips: colorChips.map((c) => ({
          color: c.color,
          count: Number(c.count),
        })),
      }),
    [mode, players, startingStack, smallBlind, bigBlind, density, denominations, colorChips]
  );

  const updateDenom = (id, field, value) => {
    setDenominations((prev) => prev.map((d) => (d.id === id ? { ...d, [field]: value } : d)));
  };
  const addDenom = () => {
    setDenominations((prev) => [
      ...prev,
      { id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, value: '', count: '' },
    ]);
  };
  const removeDenom = (id) => {
    setDenominations((prev) => (prev.length > 1 ? prev.filter((d) => d.id !== id) : prev));
  };

  const updateColor = (id, field, value) => {
    setColorChips((prev) => prev.map((c) => (c.id === id ? { ...c, [field]: value } : c)));
  };
  const addColor = () => {
    setColorChips((prev) => [
      ...prev,
      { id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, color: '', count: '' },
    ]);
  };
  const removeColor = (id) => {
    setColorChips((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== id) : prev));
  };

  const playersNum = Number(players);
  const stackNum = Number(startingStack);
  const playersInvalid = !Number.isFinite(playersNum) || Math.floor(playersNum) < 2;
  const stackInvalid = !Number.isFinite(stackNum) || stackNum <= 0;
  const bp = result.blindPlayability;

  return (
    <div className="space-y-5">
      {/* Top configuration controls */}
      <div className="rounded-xl border border-slate-800 bg-[#151921] p-4 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-400 mb-1.5">
              Chip input mode
            </div>
            <div className="inline-flex rounded-lg bg-[#0e1219] p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => setMode('denominations')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  mode === 'denominations'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                With denominations
              </button>
              <button
                type="button"
                onClick={() => setMode('blank')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  mode === 'blank'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Blank (by color)
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-400 mb-1.5">
              Physical chips per player
            </div>
            <div className="inline-flex rounded-lg bg-[#0e1219] p-1 border border-slate-800">
              {[
                { id: 'fewer', label: 'Fewer' },
                { id: 'balanced', label: 'Balanced' },
                { id: 'more', label: 'More' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDensity(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    density === opt.id
                      ? 'bg-[#273142] text-amber-200 shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">
              Players <span className="text-slate-500">(min 2)</span>
            </span>
            <input
              type="number"
              min="2"
              step="1"
              inputMode="numeric"
              value={players}
              onChange={(e) => setPlayers(e.target.value)}
              className={`w-full rounded-lg bg-[#0e1219] border px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none ${
                playersInvalid
                  ? 'border-rose-500/80 focus:border-rose-400'
                  : 'border-slate-700 focus:border-emerald-500'
              }`}
            />
            {playersInvalid && (
              <span className="text-[11px] text-rose-400 mt-1 block">At least 2 players required.</span>
            )}
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">
              Starting stack
            </span>
            <input
              type="number"
              min="0.01"
              step="any"
              inputMode="decimal"
              value={startingStack}
              onChange={(e) => setStartingStack(e.target.value)}
              className={`w-full rounded-lg bg-[#0e1219] border px-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none ${
                stackInvalid
                  ? 'border-rose-500/80 focus:border-rose-400'
                  : 'border-slate-700 focus:border-emerald-500'
              }`}
            />
            {stackInvalid && (
              <span className="text-[11px] text-rose-400 mt-1 block">Must be greater than 0.</span>
            )}
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">
              Starting SB <span className="text-slate-500">(optional)</span>
            </span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={smallBlind}
              onChange={(e) => setSmallBlind(e.target.value)}
              placeholder="e.g. 25"
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1">
              Starting BB <span className="text-slate-500">(optional)</span>
            </span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={bigBlind}
              onChange={(e) => setBigBlind(e.target.value)}
              placeholder="e.g. 50"
              className="w-full rounded-lg bg-[#0e1219] border border-slate-700 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </label>
        </div>
      </div>

      {/* 2-column Denominations table OR Chip Colors table */}
      {mode === 'denominations' ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-200">
              Chip set denominations
            </h3>
            <button
              type="button"
              onClick={addDenom}
              className="px-3 py-1.5 rounded-lg bg-[#1d2430] hover:bg-[#273142] border border-slate-700 text-xs font-semibold text-slate-100 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={13} /> Add denomination
            </button>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#151921] text-xs text-slate-400">
                  <th className="py-2.5 px-3 font-medium">Denomination</th>
                  <th className="py-2.5 px-3 font-medium">Amount (total in set)</th>
                  <th className="py-2.5 px-3 w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {denominations.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={row.value}
                        onChange={(e) => updateDenom(row.id, 'value', e.target.value)}
                        placeholder="e.g. 25"
                        className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-amber-200 tabular-nums placeholder:text-slate-600 focus:outline-none focus:border-amber-500/70"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={row.count}
                        onChange={(e) => updateDenom(row.id, 'count', e.target.value)}
                        placeholder="e.g. 100"
                        className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-slate-100 tabular-nums placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/70"
                      />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeDenom(row.id)}
                        disabled={denominations.length <= 1}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        title="Remove denomination"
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
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">
                Blank chip colors
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Standard values or individual ×1,000 assignments are preferred, avoiding 10, 50, 10k, and 50k unless needed for blinds or exactness.
              </p>
            </div>
            <button
              type="button"
              onClick={addColor}
              className="px-3 py-1.5 rounded-lg bg-[#1d2430] hover:bg-[#273142] border border-slate-700 text-xs font-semibold text-slate-100 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={13} /> Add color
            </button>
          </div>

          <datalist id="blank-chip-colors-list">
            {CHIP_COLOR_DEFS.map((def) => (
              <option key={def.key} value={def.label} />
            ))}
          </datalist>

          <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#151921] text-xs text-slate-400">
                  <th className="py-2.5 px-3 font-medium">Color</th>
                  <th className="py-2.5 px-3 font-medium">Amount (total in set)</th>
                  <th className="py-2.5 px-3 w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {colorChips.map((row) => {
                  const def = matchChipColorDef(row.color);
                  return (
                    <tr key={row.id}>
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-slate-500/70 shrink-0"
                            style={{ backgroundColor: def?.swatch || '#475569' }}
                          />
                          <input
                            type="text"
                            list="blank-chip-colors-list"
                            value={row.color}
                            onChange={(e) => updateColor(row.id, 'color', e.target.value)}
                            placeholder="e.g. Red, Green, Black"
                            className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/70"
                          />
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          value={row.count}
                          onChange={(e) => updateColor(row.id, 'count', e.target.value)}
                          placeholder="e.g. 100"
                          className="w-full rounded-lg bg-[#151921] border border-slate-700/80 px-2.5 py-1.5 text-sm text-slate-100 tabular-nums placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/70"
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => removeColor(row.id)}
                          disabled={colorChips.length <= 1}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                          title="Remove color"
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
      )}

      {/* Distribution output */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-200">
            Starting stack per player
          </h3>
          {!result.error && bp?.checked && (
            <div className="text-xs text-slate-400 flex items-center gap-2">
              {result.stackInBb !== null && (
                <span className="tabular-nums text-slate-300 font-medium">
                  {result.stackInBb} BB
                </span>
              )}
              <span aria-hidden="true">·</span>
              {bp.canPostSb && bp.canPostBb ? (
                <span className="text-emerald-400">
                  Blinds postable cleanly
                </span>
              ) : (
                <span className="text-amber-400">
                  Cannot post starting blinds exactly
                </span>
              )}
            </div>
          )}
        </div>

        {result.error ? (
          <div className="rounded-xl border border-rose-800/60 bg-rose-950/30 p-3.5 text-sm text-rose-200 flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0 text-rose-400" />
            <span>{result.error}</span>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
                <div className="text-xs text-slate-400">Stack / player</div>
                <div className={`text-base font-bold tabular-nums ${result.exact ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {formatChipValue(result.achievedStack)}
                </div>
              </div>
              <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
                <div className="text-xs text-slate-400">Chips / player</div>
                <div className="text-base font-bold text-slate-100 tabular-nums">
                  {result.totalChipsPerPlayer}
                </div>
              </div>
              <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
                <div className="text-xs text-slate-400">Depth</div>
                <div className="text-base font-bold text-slate-100 tabular-nums">
                  {result.stackInBb !== null ? `${result.stackInBb} BB` : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-[#0e1219] border border-slate-800 px-3 py-2.5">
                <div className="text-xs text-slate-400">Status</div>
                {result.exact ? (
                  <div className="text-sm font-semibold text-emerald-400 flex items-center gap-1.5 mt-0.5">
                    <CheckCircle2 size={15} /> Exact match
                  </div>
                ) : (
                  <div className="text-sm font-semibold text-amber-400 flex items-center gap-1.5 mt-0.5">
                    <AlertTriangle size={15} /> Short {formatChipValue(result.shortfall)}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0e1219] overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#151921] text-xs text-slate-400">
                    {mode === 'blank' && <th className="py-2.5 px-3 font-medium">Color</th>}
                    <th className="py-2.5 px-3 font-medium">{mode === 'blank' ? 'Assigned denom' : 'Denomination'}</th>
                    <th className="py-2.5 px-3 font-medium text-right">Per player</th>
                    <th className="py-2.5 px-3 font-medium text-right">Value</th>
                    <th className="py-2.5 px-3 font-medium text-right">Used / set</th>
                    <th className="py-2.5 px-3 font-medium text-right">Leftover</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {result.distribution.map((row) => {
                    const note = mode === 'blank' ? sourceTag(row.assignmentSource) : null;
                    return (
                      <tr key={`${row.color || ''}_${row.value}`} className={row.perPlayer === 0 ? 'opacity-60' : ''}>
                        {mode === 'blank' && (
                          <td className="py-2 px-3 text-sm font-medium text-slate-100 whitespace-nowrap">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="w-3 h-3 rounded-full border border-slate-500/70 shrink-0"
                                style={{ backgroundColor: row.swatch || '#64748b' }}
                              />
                              {row.color}
                            </span>
                          </td>
                        )}
                        <td className="py-2 px-3 text-sm font-semibold text-amber-200 tabular-nums whitespace-nowrap">
                          {formatChipValue(row.value)}
                          {note && (
                            <span className="text-xs font-normal text-slate-400 ml-2">
                              {note}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-sm font-semibold text-slate-100 tabular-nums text-right">
                          {row.perPlayer}
                        </td>
                        <td className="py-2 px-3 text-sm text-slate-300 tabular-nums text-right">
                          {formatChipValue(row.value * row.perPlayer)}
                        </td>
                        <td className="py-2 px-3 text-sm text-slate-300 tabular-nums text-right">
                          {row.totalNeeded} / {row.available}
                        </td>
                        <td className="py-2 px-3 text-sm text-slate-400 tabular-nums text-right">
                          {row.leftover}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
