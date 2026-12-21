import React from 'react';
import { Settings, X, ShieldCheck, Sparkles } from 'lucide-react';
import { TABLE_THEMES, DECK_STYLES, deckSuitColorClass } from '@/lib/tableAppearance';
import { ThemeToggleButton } from '@/lib/ThemeContext';

const shell = 'fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4';
const card = 'bg-[#181d24] border border-slate-700/80 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-fade-in';
const rowBorder = 'flex items-center justify-between border-t border-slate-800/80 pt-3';
const toggleClass = (active) =>
  `px-3 py-1 rounded-lg font-bold border transition-all cursor-pointer ${
    active ? 'bg-amber-500/20 text-amber-300 border-amber-500/50' : 'bg-slate-800 text-slate-300 border-slate-700'
  }`;

function ModalFrame({ title, onClose, children }) {
  return (
    <div className={shell}>
      <div className={card}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#12161c]">
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <Settings size={18} className="text-amber-400" />
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
        {children}
        <div className="px-4 py-3 bg-[#12161c] border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs cursor-pointer shadow"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * GO-mode settings are per player: the acting player picks how their own screen looks.
 * Defaults when a game starts: chips, 2-color deck.
 */
function GoPlayerSettings({ onClose, goPlayerName, goPlayerPrefs = {}, onUpdateGoPlayerPrefs }) {
  const unit = goPlayerPrefs.displayUnit || 'chips';
  const colors = goPlayerPrefs.suitColors || 2;

  return (
    <ModalFrame title={`Player Settings${goPlayerName ? ` · ${goPlayerName}` : ''}`} onClose={onClose}>
      <div className="p-4 space-y-3.5 text-xs">
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-200 leading-relaxed">
          These settings apply to <span className="font-bold">{goPlayerName || 'this player'}</span> only. Everyone else keeps their own.
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="font-bold text-white">Show Stack In</div>
            <div className="text-[11px] text-slate-400">Chips or big blinds</div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateGoPlayerPrefs({ displayUnit: unit === 'bb' ? 'chips' : 'bb' })}
            className={toggleClass(unit === 'bb')}
          >
            {unit === 'bb' ? 'Big Blinds' : 'Chips'}
          </button>
        </div>

        <div className={rowBorder}>
          <div>
            <div className="font-bold text-white">Deck Colors</div>
            <div className="text-[11px] text-slate-400">2-color (red/black) or 4-color</div>
          </div>
          <button type="button" onClick={() => onUpdateGoPlayerPrefs({ suitColors: colors === 4 ? 2 : 4 })} className={toggleClass(colors === 4)}>
            {colors === 4 ? '4 Colors' : '2 Colors'}
          </button>
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-[#12161c] border border-slate-800 px-3 py-2 text-[11px] text-slate-400 leading-relaxed">
          <ShieldCheck size={14} className="text-emerald-400 shrink-0 mt-0.5" />
          Every turn starts behind a hold-to-open screen, so a stray tap cannot see or act for you. Hole cards stay hidden unless you hold to show them.
        </div>
      </div>
    </ModalFrame>
  );
}

export default function SettingsModal({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  isGoMode,
  goPlayerName = '',
  goPlayerPrefs = {},
  onUpdateGoPlayerPrefs,
}) {
  if (!isOpen) return null;

  if (isGoMode) {
    return (
      <GoPlayerSettings
        onClose={onClose}
        goPlayerName={goPlayerName}
        goPlayerPrefs={goPlayerPrefs}
        onUpdateGoPlayerPrefs={onUpdateGoPlayerPrefs || (() => {})}
      />
    );
  }

  const isBB = settings.displayUnit === 'bb';
  const is4Color = settings.suitColors === 4;
  const currentActionMode =
    settings.actionDisplayMode === 'last_only'
      ? 'last_action'
      : settings.actionDisplayMode || 'all';
  const activeTheme = settings.tableTheme || 'midnight';
  const activeDeck = settings.deckStyle || 'classic';
  const animsSmooth = (settings.tableAnimations || 'smooth') !== 'minimal';

  return (
    <ModalFrame title="Display & Table Settings" onClose={onClose}>
      <div className="p-4 space-y-3.5 text-xs max-h-[72dvh] overflow-y-auto">
        {/* Custom Session Name */}
        <div className="space-y-1 pb-1">
          <div className="font-bold text-white">Session Name (Optional)</div>
          <input
            type="text"
            value={settings.sessionName || ''}
            onChange={(e) => onUpdateSettings({ sessionName: e.target.value })}
            placeholder="e.g. Friday Night Game"
            className="w-full bg-[#12161c] border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs font-semibold focus:outline-none focus:border-amber-400 placeholder:text-slate-500"
          />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="font-bold text-white">Amounts</div>
            <div className="text-[11px] text-slate-400">Show or hide chip/money values</div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ hideAmounts: !settings.hideAmounts })}
            className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer border ${
              settings.hideAmounts ? 'bg-amber-500/20 text-amber-300 border-amber-500/50' : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            {settings.hideAmounts ? 'Hidden' : 'Shown'}
          </button>
        </div>

        {/* Hide / Show Position */}
        <div className={rowBorder}>
          <div>
            <div className="font-bold text-white">Player Positions</div>
            <div className="text-[11px] text-slate-400">Show or hide position badges</div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ showPosition: !settings.showPosition })}
            className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer border ${
              settings.showPosition ? 'bg-amber-500/20 text-amber-300 border-amber-500/50' : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            {settings.showPosition ? 'Shown' : 'Hidden'}
          </button>
        </div>

        {/* Stack Units */}
        <div className={rowBorder}>
          <div>
            <div className="font-bold text-white">Stack Units</div>
            <div className="text-[11px] text-slate-400">Display in Chips or Big Blinds</div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ displayUnit: isBB ? 'chips' : 'bb' })}
            className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer border ${
              isBB ? 'bg-amber-500/20 text-amber-300 border-amber-500/50' : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            {isBB ? 'Big Blinds (BB)' : 'Chips'}
          </button>
        </div>

        {/* Suit Colors */}
        <div className={rowBorder}>
          <div>
            <div className="font-bold text-white">Suit Colors</div>
            <div className="text-[11px] text-slate-400">2-color (Red/Black) or 4-color</div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ suitColors: is4Color ? 2 : 4 })}
            className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer border ${
              is4Color ? 'bg-amber-500/20 text-amber-300 border-amber-500/50' : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            {is4Color ? '4 Colors' : '2 Colors'}
          </button>
        </div>

        <div className={rowBorder}>
          <div>
            <div className="font-bold text-white">Stacks Row</div>
            <div className="text-[11px] text-slate-400">Show every player's stack in a row under the table</div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ showStacksRow: !settings.showStacksRow })}
            className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer border ${
              settings.showStacksRow ? 'bg-amber-500/20 text-amber-300 border-amber-500/50' : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            {settings.showStacksRow ? 'Shown' : 'Hidden'}
          </button>
        </div>

        <div className={rowBorder}>
          <div>
            <div className="font-bold text-white">Appearance</div>
            <div className="text-[11px] text-slate-400">Switch between Dark and Light mode across all views</div>
          </div>
          <ThemeToggleButton showLabel />
        </div>

        {/* Table Felt Theme Picker */}
        <div className={`${rowBorder} flex-col items-stretch gap-2`}>
          <div>
            <div className="font-bold text-white">Table Theme</div>
            <div className="text-[11px] text-slate-400">Pick a felt &amp; rail finish for the live table</div>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {TABLE_THEMES.map((t) => {
              const selected = activeTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdateSettings({ tableTheme: t.id })}
                  className={`flex flex-col items-center gap-1 rounded-xl p-1.5 border cursor-pointer transition-all ${
                    selected
                      ? 'border-amber-400 bg-amber-500/10 ring-1 ring-amber-400/50'
                      : 'border-slate-700/80 bg-[#12161c] hover:border-slate-500'
                  }`}
                >
                  <span
                    className="w-full h-6 rounded-md border"
                    style={{ background: t.swatch, borderColor: t.railBorder }}
                  />
                  <span className={`text-[9px] font-semibold truncate w-full text-center ${selected ? 'text-amber-300' : 'text-slate-400'}`}>
                    {t.label.replace('Royal ', '')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Card Deck Style Picker with Live Mini Preview */}
        <div className={`${rowBorder} flex-col items-stretch gap-2`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-white">Card Deck Style</div>
              <div className="text-[11px] text-slate-400">Classic, Jumbo phone index, or Dark Matte</div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {[
                { rank: 'A', suit: 's' },
                { rank: 'K', suit: 'h' },
              ].map((c) => {
                const face = activeDeck === 'dark'
                  ? 'deck-dark-card bg-gradient-to-b from-[#232730] to-[#15181e] border border-slate-600'
                  : 'bg-gradient-to-b from-white to-slate-100 border border-slate-300';
                const col = deckSuitColorClass(c.suit, settings.suitColors || 2, activeDeck);
                return (
                  <span
                    key={c.rank}
                    className={`w-6 h-8 rounded flex ${activeDeck === 'jumbo' ? 'flex-col leading-none text-[10px]' : 'text-[10px]'} items-center justify-center font-black shadow ${face} ${col}`}
                  >
                    <span>{c.rank}</span>
                    <span className="suit-glyph">{c.suit === 's' ? '♠' : '♥'}</span>
                  </span>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {DECK_STYLES.map((d) => {
              const selected = activeDeck === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onUpdateSettings({ deckStyle: d.id })}
                  className={`py-2 px-1.5 rounded-xl border text-center cursor-pointer transition-all ${
                    selected
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                      : 'bg-[#12161c] border-slate-700/80 text-slate-300 hover:border-slate-500 font-semibold'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Table Animations */}
        <div className={rowBorder}>
          <div>
            <div className="font-bold text-white flex items-center gap-1.5">
              <Sparkles size={13} className="text-amber-400" />
              <span>Table Animations</span>
            </div>
            <div className="text-[11px] text-slate-400">Card deals, chip pops &amp; active seat glow</div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ tableAnimations: animsSmooth ? 'minimal' : 'smooth' })}
            className={toggleClass(animsSmooth)}
          >
            {animsSmooth ? 'Smooth' : 'Minimal'}
          </button>
        </div>

        <div className={`${rowBorder} flex-col items-stretch gap-2`}>
          <div>
            <div className="font-bold text-white">Action Display</div>
            <div className="text-[11px] text-slate-400">Show all actions, last action, or last bet/raise on current street</div>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'all', label: 'All Action' },
              { id: 'last_action', label: 'Last Action' },
              { id: 'last_aggressive', label: 'Last Aggressive' },
            ].map((opt) => {
              const selected = currentActionMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ actionDisplayMode: opt.id })}
                  className={`py-2 px-1.5 rounded-xl border text-center cursor-pointer transition-all text-[11px] leading-tight ${
                    selected
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                      : 'bg-[#12161c] border-slate-700/80 text-slate-300 hover:border-slate-500 font-semibold'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </ModalFrame>
  );
}
