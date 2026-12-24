import React, { useEffect, useMemo, useState } from 'react';
import { X, Plus, Trash2, Copy, Sliders, UserCheck, Sparkles, Save } from 'lucide-react';
import {
  CUSTOM_BOT_COLORS,
  CUSTOM_BOT_PRESETS,
  deleteCustomBot,
  deriveBotProfileFromStats,
  describeCustomBot,
  listCustomBots,
  normalizeCustomBotInput,
  saveCustomBot,
} from '@/lib/customBotsStore';
import {
  analyzePlayerLeaks,
  collectSavedHandsFromStores,
  extractDistinctPlayerNames,
} from '@/lib/handAnalytics';

const SLIDER_FIELDS = [
  { key: 'vpip', label: 'VPIP', min: 8, max: 85, suffix: '%', hint: 'Hands played preflop' },
  { key: 'pfr', label: 'PFR', min: 2, max: 70, suffix: '%', hint: 'Preflop raise frequency' },
  { key: 'threeBet', label: '3-Bet', min: 1, max: 35, suffix: '%', hint: 'Preflop re-raise frequency' },
  { key: 'cbet', label: 'Flop C-Bet', min: 10, max: 95, suffix: '%', hint: 'Postflop continuation bet' },
  { key: 'aggression', label: 'Aggression', min: 5, max: 95, suffix: '%', hint: 'Raising & sizing pressure' },
  { key: 'bluffFreq', label: 'Bluff Freq', min: 0, max: 45, suffix: '%', hint: 'Semi-bluff & air frequency' },
  { key: 'foldToCbet', label: 'Fold vs C-Bet', min: 10, max: 90, suffix: '%', hint: 'Give-up rate vs flop bets' },
  { key: 'callDown', label: 'Call-Down', min: 10, max: 90, suffix: '%', hint: 'Stickiness to showdown' },
];

function blankDraft(preset = CUSTOM_BOT_PRESETS[1]) {
  return {
    id: null,
    name: preset.label,
    shortLabel: preset.shortLabel,
    color: preset.color,
    sourcePlayer: null,
    notes: preset.notes || '',
    vpip: preset.vpip,
    pfr: preset.pfr,
    threeBet: preset.threeBet,
    cbet: preset.cbet,
    aggression: preset.aggression,
    bluffFreq: preset.bluffFreq,
    foldToCbet: preset.foldToCbet,
    callDown: preset.callDown,
  };
}

export default function CustomBotBuilderModal({ onClose, onSaved }) {
  const [bots, setBots] = useState(() => listCustomBots());
  const [draft, setDraft] = useState(() => {
    const existing = listCustomBots();
    return existing.length > 0 ? { ...existing[0] } : blankDraft();
  });
  const [importPlayer, setImportPlayer] = useState('');
  const [feedback, setFeedback] = useState('');

  // Pull real players from saved Action Tracker / Bot / Club hands
  const savedHands = useMemo(() => {
    try {
      return collectSavedHandsFromStores();
    } catch {
      return [];
    }
  }, []);

  const trackedPlayers = useMemo(() => {
    try {
      return extractDistinctPlayerNames(savedHands).slice(0, 40);
    } catch {
      return [];
    }
  }, [savedHands]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const normalizedPreview = useMemo(() => normalizeCustomBotInput(draft), [draft]);
  const summary = useMemo(() => describeCustomBot(normalizedPreview), [normalizedPreview]);

  const flash = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 2500);
  };

  const handleApplyPreset = (preset) => {
    setDraft((prev) => ({
      ...prev,
      color: preset.color,
      vpip: preset.vpip,
      pfr: preset.pfr,
      threeBet: preset.threeBet,
      cbet: preset.cbet,
      aggression: preset.aggression,
      bluffFreq: preset.bluffFreq,
      foldToCbet: preset.foldToCbet,
      callDown: preset.callDown,
      notes: preset.notes,
    }));
    flash(`Loaded ${preset.label} sliders`);
  };

  const handleImportPlayer = () => {
    if (!importPlayer) return;
    const report = analyzePlayerLeaks(savedHands, importPlayer);
    const derived = deriveBotProfileFromStats(importPlayer, report);
    setDraft({
      ...derived,
      id: draft.id || null,
    });
    flash(`Imported ${importPlayer}'s tendencies`);
  };

  const handleSave = () => {
    const saved = saveCustomBot(draft);
    const nextList = listCustomBots();
    setBots(nextList);
    setDraft({ ...saved });
    onSaved?.(nextList, saved);
    flash(`Saved "${saved.name}"`);
  };

  const handleDelete = (id) => {
    deleteCustomBot(id);
    const nextList = listCustomBots();
    setBots(nextList);
    if (draft.id === id) {
      setDraft(nextList.length > 0 ? { ...nextList[0] } : blankDraft());
    }
    onSaved?.(nextList, null);
    flash('Deleted custom bot');
  };

  const handleDuplicate = (bot) => {
    setDraft({
      ...bot,
      id: null,
      name: `${bot.name} Copy`.slice(0, 26),
    });
    flash('Editing copy — click Save');
  };

  const setSlider = (key, val) => {
    setDraft((prev) => {
      const next = { ...prev, [key]: Number(val) };
      if (key === 'vpip' && next.pfr > next.vpip) next.pfr = next.vpip;
      if (key === 'pfr' && next.pfr > next.vpip) next.vpip = next.pfr;
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-4xl max-h-[92vh] rounded-2xl border border-[#2a2f37] bg-[#14171c] text-slate-100 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#2a2f37] bg-[#1a1d22] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shrink-0">
              <Sliders size={16} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">Custom Bot Personality Builder</h2>
              <p className="text-[11px] text-slate-400">
                Tune exploitative opponents or import tendencies from real tracked hands.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {feedback && (
              <span className="text-[11px] font-semibold text-emerald-300 bg-emerald-950/70 border border-emerald-500/40 px-2.5 py-1 rounded-lg">
                {feedback}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[#12161f] hover:bg-slate-800 border border-[#2a2f37] text-slate-300 cursor-pointer"
              aria-label="Close builder"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-[240px_1fr] divide-y md:divide-y-0 md:divide-x divide-[#2a2f37]">
          {/* Left sidebar: Saved Custom Bots */}
          <div className="p-3 space-y-2.5 bg-[#12151a]">
            <button
              type="button"
              onClick={() => setDraft(blankDraft())}
              className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus size={14} /> New Custom Bot
            </button>

            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500 px-1 pt-1">
              Saved ({bots.length})
            </div>

            {bots.length === 0 ? (
              <div className="text-xs text-slate-500 px-2 py-6 text-center rounded-xl border border-dashed border-[#2a2f37]">
                No custom bots yet. Pick a preset or import a player to create one.
              </div>
            ) : (
              <div className="space-y-1.5">
                {bots.map((b) => {
                  const active = draft.id === b.id;
                  return (
                    <div
                      key={b.id}
                      onClick={() => setDraft({ ...b })}
                      className={`rounded-xl p-2.5 border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#1f2630] border-emerald-500/60'
                          : 'bg-[#171b21] border-[#2a2f37] hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: b.color || '#10b981' }}
                          />
                          <span className="text-xs font-bold text-white truncate">{b.name}</span>
                        </div>
                        <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/40 text-slate-300 shrink-0">
                          {b.shortLabel}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-400">
                        <span>
                          {b.vpip}/{b.pfr}/{b.threeBet}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleDuplicate(b); }}
                            className="p-1 hover:text-white cursor-pointer"
                            title="Duplicate"
                          >
                            <Copy size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleDelete(b.id); }}
                            className="p-1 hover:text-rose-400 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right pane: Editor */}
          <div className="p-4 space-y-4">
            {/* Identity row */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_92px_auto] gap-3 items-end">
              <div>
                <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                  Bot Name
                </label>
                <input
                  type="text"
                  value={draft.name}
                  maxLength={26}
                  onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                  placeholder="e.g. Friday Whale"
                  className="w-full rounded-xl bg-[#0f1216] border border-[#2a2f37] px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                  Tag
                </label>
                <input
                  type="text"
                  value={draft.shortLabel}
                  maxLength={5}
                  onChange={(e) => setDraft((d) => ({ ...d, shortLabel: e.target.value.toUpperCase() }))}
                  placeholder="TAG"
                  className="w-full rounded-xl bg-[#0f1216] border border-[#2a2f37] px-3 py-2 text-sm font-mono uppercase text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                  Badge
                </label>
                <div className="flex items-center gap-1.5 py-1.5">
                  {CUSTOM_BOT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, color: hex }))}
                      className={`w-6 h-6 rounded-full cursor-pointer border-2 transition-transform ${
                        draft.color === hex ? 'border-white scale-110' : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Color ${hex}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Import from Real Player Stats */}
            <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-300">
                <UserCheck size={13} /> Import from Real Player Stats
              </div>
              {trackedPlayers.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Play or record hands in Action Tracker, Play Bots, or Club tables to import any player's tendencies.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <select
                    value={importPlayer}
                    onChange={(e) => setImportPlayer(e.target.value)}
                    className="flex-1 min-w-[160px] rounded-lg bg-[#0f1216] border border-[#2a2f37] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400"
                  >
                    <option value="">Choose a tracked player...</option>
                    {trackedPlayers.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!importPlayer}
                    onClick={handleImportPlayer}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                  >
                    Import Tendencies
                  </button>
                </div>
              )}
            </div>

            {/* Preset quick fills */}
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                Starting Presets
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CUSTOM_BOT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleApplyPreset(p)}
                    className="px-2.5 py-1 rounded-lg bg-[#1c2128] hover:bg-[#252c36] border border-[#2a2f37] text-[11px] font-semibold text-slate-200 cursor-pointer flex items-center gap-1.5"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tuning Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SLIDER_FIELDS.map((field) => {
                const value = draft[field.key] ?? field.min;
                return (
                  <div
                    key={field.key}
                    className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] px-3 py-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">{field.label}</span>
                      <span className="font-mono font-bold text-emerald-300 tabular-nums">
                        {value}{field.suffix}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={field.min}
                      max={field.max}
                      value={value}
                      onChange={(e) => setSlider(field.key, e.target.value)}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                    <div className="text-[10px] text-slate-500">{field.hint}</div>
                  </div>
                );
              })}
            </div>

            {/* Notes + Live Preview */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-300 flex items-center gap-1.5">
                  <Sparkles size={13} /> Profile Preview: {summary.archetype}
                </span>
                <span className="font-mono text-[11px] text-amber-200/80">
                  {normalizedPreview.vpip} VPIP · {normalizedPreview.pfr} PFR · {normalizedPreview.threeBet} 3B
                </span>
              </div>
              <p className="text-[11px] text-slate-300">{summary.exploitTip}</p>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                Scouting Notes (optional)
              </label>
              <input
                type="text"
                value={draft.notes}
                maxLength={180}
                onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                placeholder="e.g. Over-folds flop check-raises, double barrels turn draws..."
                className="w-full rounded-xl bg-[#0f1216] border border-[#2a2f37] px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#1a1d22] hover:bg-[#252a32] border border-[#2a2f37] text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Done
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow"
              >
                <Save size={14} /> {draft.id ? 'Update Custom Bot' : 'Save Custom Bot'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
