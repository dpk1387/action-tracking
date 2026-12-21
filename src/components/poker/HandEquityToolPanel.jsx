import React, { useMemo, useState } from 'react';
import { Plus, Trash2, RotateCcw, Spade } from 'lucide-react';
import {
  RANKS_DESC,
  SUITS,
  SUIT_SYMBOLS,
  makeCardInt,
  cardIntToCode,
  calculateHandRangeEquity,
  parseHandOrRange,
} from '@/lib/toolsMath';

const PLAYER_COLORS = [
  { bar: 'bg-emerald-500', text: 'text-emerald-400', ring: 'border-emerald-500/70' },
  { bar: 'bg-sky-500', text: 'text-sky-400', ring: 'border-sky-500/70' },
  { bar: 'bg-amber-500', text: 'text-amber-400', ring: 'border-amber-500/70' },
  { bar: 'bg-rose-500', text: 'text-rose-400', ring: 'border-rose-500/70' },
];

const SUIT_TEXT_CLASS = {
  s: 'text-slate-200',
  h: 'text-rose-400',
  d: 'text-sky-400',
  c: 'text-emerald-400',
};

const PRESETS = [
  {
    label: 'AKs vs QQ',
    players: ['AsKs', 'QhQd'],
    board: [],
    dead: [],
  },
  {
    label: 'Set vs Draw',
    players: ['7s7d', 'AhKh'],
    board: ['Qh', '7h', '2c'],
    dead: [],
  },
  {
    label: 'AA vs Range',
    players: ['AsAd', 'JJ+,AQs+,AKo'],
    board: [],
    dead: [],
  },
  {
    label: '3-Way',
    players: ['AcAh', 'KdKs', 'JhTh'],
    board: [],
    dead: [],
  },
];

function CardChip({ cardInt, onRemove }) {
  const code = cardIntToCode(cardInt);
  const rank = code[0];
  const suit = code[1];
  return (
    <button
      type="button"
      onClick={onRemove}
      title={`Remove ${code}`}
      className="px-2 py-1 rounded-md bg-[#0e1219] border border-slate-700 hover:border-rose-500/60 text-xs font-mono font-bold inline-flex items-center gap-0.5 cursor-pointer transition-colors"
    >
      <span className="text-white">{rank}</span>
      <span className={SUIT_TEXT_CLASS[suit]}>{SUIT_SYMBOLS[suit]}</span>
    </button>
  );
}

export default function HandEquityToolPanel() {
  const [players, setPlayers] = useState([
    { id: 1, label: 'Player 1', input: 'AsKs' },
    { id: 2, label: 'Player 2', input: 'QhQd' },
  ]);
  const [board, setBoard] = useState([]);
  const [dead, setDead] = useState([]);
  const [pickerTarget, setPickerTarget] = useState('p:1'); // 'p:<id>' | 'board' | 'dead'
  const [nextId, setNextId] = useState(3);

  const equity = useMemo(
    () => calculateHandRangeEquity({ players, board, dead, iterations: 25000 }),
    [players, board, dead]
  );

  // Cards used by exact 2-card hands, board, and dead (to disable duplicate clicks)
  const usedCards = useMemo(() => {
    const map = new Map();
    board.forEach((c) => map.set(c, 'board'));
    dead.forEach((c) => map.set(c, 'dead'));
    players.forEach((p) => {
      const parsed = parseHandOrRange(p.input);
      if (parsed.isExactHand && parsed.combos.length === 1) {
        const [a, b] = parsed.combos[0];
        map.set(a, `p:${p.id}`);
        map.set(b, `p:${p.id}`);
      }
    });
    return map;
  }, [players, board, dead]);

  const handleCardPick = (cardInt) => {
    const code = cardIntToCode(cardInt);
    const owner = usedCards.get(cardInt);

    if (pickerTarget === 'board') {
      if (board.includes(cardInt)) {
        setBoard((prev) => prev.filter((c) => c !== cardInt));
      } else if (!owner && board.length < 5) {
        setBoard((prev) => [...prev, cardInt]);
      }
      return;
    }

    if (pickerTarget === 'dead') {
      if (dead.includes(cardInt)) {
        setDead((prev) => prev.filter((c) => c !== cardInt));
      } else if (!owner) {
        setDead((prev) => [...prev, cardInt]);
      }
      return;
    }

    if (pickerTarget.startsWith('p:')) {
      const pid = Number(pickerTarget.slice(2));
      const targetPlayer = players.find((p) => p.id === pid);
      if (!targetPlayer) return;
      if (owner && owner !== pickerTarget) return;

      const compact = String(targetPlayer.input || '').replace(/\s+/g, '');
      const isExact1 = /^[2-9tjqkaTJQKA][shdcSHDC]$/.test(compact);
      const isExact2 = /^[2-9tjqkaTJQKA][shdcSHDC][2-9tjqkaTJQKA][shdcSHDC]$/.test(compact);

      if (isExact1) {
        const firstCode = cardIntToCode(makeCardInt(compact[0], compact[1]));
        if (firstCode === code) {
          setPlayers((prev) => prev.map((p) => (p.id === pid ? { ...p, input: '' } : p)));
        } else {
          setPlayers((prev) =>
            prev.map((p) => (p.id === pid ? { ...p, input: `${firstCode}${code}` } : p))
          );
          // Auto-advance picker to next player or board
          const idx = players.findIndex((p) => p.id === pid);
          if (idx >= 0 && idx < players.length - 1) {
            setPickerTarget(`p:${players[idx + 1].id}`);
          } else {
            setPickerTarget('board');
          }
        }
      } else if (isExact2) {
        setPlayers((prev) => prev.map((p) => (p.id === pid ? { ...p, input: code } : p)));
      } else {
        setPlayers((prev) => prev.map((p) => (p.id === pid ? { ...p, input: code } : p)));
      }
    }
  };

  const applyPreset = (preset) => {
    const built = preset.players.map((inp, idx) => ({
      id: idx + 1,
      label: `Player ${idx + 1}`,
      input: inp,
    }));
    setPlayers(built);
    setNextId(built.length + 1);
    setBoard(preset.board.map((c) => makeCardInt(c[0], c[1])).filter((c) => c >= 0));
    setDead(preset.dead.map((c) => makeCardInt(c[0], c[1])).filter((c) => c >= 0));
    setPickerTarget('board');
  };

  const addPlayer = () => {
    if (players.length >= 4) return;
    const id = nextId;
    setNextId((n) => n + 1);
    setPlayers((prev) => [...prev, { id, label: `Player ${prev.length + 1}`, input: 'JJ+,AQs+' }]);
    setPickerTarget(`p:${id}`);
  };

  const removePlayer = (id) => {
    if (players.length <= 2) return;
    setPlayers((prev) => prev.filter((p) => p.id !== id));
    if (pickerTarget === `p:${id}`) setPickerTarget(`p:${players[0].id === id ? players[1].id : players[0].id}`);
  };

  const clearAll = () => {
    setPlayers([
      { id: 1, label: 'Player 1', input: '' },
      { id: 2, label: 'Player 2', input: '' },
    ]);
    setNextId(3);
    setBoard([]);
    setDead([]);
    setPickerTarget('p:1');
  };

  return (
    <div className="space-y-5">
      {/* Presets & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-400 mr-1">Presets:</span>
          {PRESETS.map((pr) => (
            <button
              key={pr.label}
              type="button"
              onClick={() => applyPreset(pr)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[#121417] hover:bg-[#252a32] border border-[#2a2f37] text-slate-300 cursor-pointer transition-colors whitespace-nowrap"
            >
              {pr.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={clearAll}
          className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-[#252a32] flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
        >
          <RotateCcw size={12} /> Clear
        </button>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Inputs & Results */}
        <div className="lg:col-span-6 space-y-4">
          {/* Players */}
          <div className="space-y-2.5">
            {players.map((p, idx) => {
              const style = PLAYER_COLORS[idx % PLAYER_COLORS.length];
              const isSelected = pickerTarget === `p:${p.id}`;
              const parsed = parseHandOrRange(p.input);
              const res = equity.results?.find((r) => r.id === p.id);

              return (
                <div
                  key={p.id}
                  onClick={() => setPickerTarget(`p:${p.id}`)}
                  className={`rounded-xl border bg-[#121417] p-3 transition-colors cursor-pointer ${
                    isSelected ? style.ring : 'border-[#2a2f37] hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold ${style.text}`}>{p.label}</span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {parsed.combos.length > 0 ? `${parsed.combos.length} combo${parsed.combos.length === 1 ? '' : 's'}` : 'empty'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {res && (
                        <span className="text-sm font-mono font-bold text-white tabular-nums">
                          {res.equity.toFixed(2)}%
                        </span>
                      )}
                      {players.length > 2 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removePlayer(p.id);
                          }}
                          className="p-1 rounded text-slate-500 hover:text-rose-400 cursor-pointer"
                          title="Remove player"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={p.input}
                    onFocus={() => setPickerTarget(`p:${p.id}`)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPlayers((prev) => prev.map((item) => (item.id === p.id ? { ...item, input: val } : item)));
                    }}
                    placeholder="e.g. AsKs or AA,KK,QQ+,AJs-ATs"
                    className="w-full rounded-lg bg-[#0e1219] border border-slate-700/80 px-3 py-2 text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                  />

                  {res && (
                    <div className="mt-2.5 space-y-1.5">
                      <div className="h-2 rounded-full bg-slate-800/80 overflow-hidden">
                        <div
                          className={`h-full ${style.bar} transition-all duration-200`}
                          style={{ width: `${Math.max(0, Math.min(100, res.equity))}%` }}
                        />
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                        <span>Win {res.winPct.toFixed(2)}%</span>
                        <span className="text-slate-600">·</span>
                        <span>Tie {res.tiePct.toFixed(2)}%</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {players.length < 4 && (
              <button
                type="button"
                onClick={addPlayer}
                className="w-full py-2 rounded-xl border border-dashed border-[#2a2f37] hover:border-slate-500 text-xs font-semibold text-slate-400 hover:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus size={14} /> Add Player (up to 4)
              </button>
            )}
          </div>

          {/* Board & Dead Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              onClick={() => setPickerTarget('board')}
              className={`rounded-xl border bg-[#121417] p-3 cursor-pointer transition-colors ${
                pickerTarget === 'board' ? 'border-amber-500/70' : 'border-[#2a2f37] hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-amber-300">Board ({board.length}/5)</span>
                {board.length > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setBoard([]);
                    }}
                    className="text-[11px] text-slate-500 hover:text-slate-200 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 min-h-[28px] items-center">
                {board.length === 0 ? (
                  <span className="text-[11px] text-slate-600">Preflop (click cards to deal)</span>
                ) : (
                  board.map((c) => (
                    <CardChip
                      key={c}
                      cardInt={c}
                      onRemove={() => setBoard((prev) => prev.filter((x) => x !== c))}
                    />
                  ))
                )}
              </div>
            </div>

            <div
              onClick={() => setPickerTarget('dead')}
              className={`rounded-xl border bg-[#121417] p-3 cursor-pointer transition-colors ${
                pickerTarget === 'dead' ? 'border-slate-400/70' : 'border-[#2a2f37] hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-300">Dead Cards ({dead.length})</span>
                {dead.length > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDead([]);
                    }}
                    className="text-[11px] text-slate-500 hover:text-slate-200 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 min-h-[28px] items-center">
                {dead.length === 0 ? (
                  <span className="text-[11px] text-slate-600">Folded / exposed cards</span>
                ) : (
                  dead.map((c) => (
                    <CardChip
                      key={c}
                      cardInt={c}
                      onRemove={() => setDead((prev) => prev.filter((x) => x !== c))}
                    />
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Calculation Summary / Error */}
          {equity.error ? (
            <div className="rounded-xl border border-rose-800/60 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-300">
              {equity.error}
            </div>
          ) : (
            <div className="rounded-xl border border-[#2a2f37] bg-[#121417] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <Spade size={13} className="text-emerald-400" />
                <span className="font-semibold text-slate-200">
                  {equity.method === 'exact' ? 'Exact Enumeration' : 'Monte Carlo Simulation'}
                </span>
              </div>
              <span className="font-mono tabular-nums">
                {equity.trials?.toLocaleString()} {equity.method === 'exact' ? 'runouts' : 'trials'} · {equity.boardCount} board · {equity.deadCount} dead
              </span>
            </div>
          )}
        </div>

        {/* Right: 52-card matrix picker */}
        <div className="lg:col-span-6 rounded-xl border border-[#2a2f37] bg-[#121417] p-3.5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-slate-200">
              Pick cards for:{' '}
              <span className="text-emerald-400">
                {pickerTarget === 'board'
                  ? 'Board'
                  : pickerTarget === 'dead'
                  ? 'Dead Cards'
                  : players.find((p) => `p:${p.id}` === pickerTarget)?.label || 'Player'}
              </span>
            </span>
            <span className="text-[11px] text-slate-500">Range syntax: AA, QQ+, AJs-ATs, *</span>
          </div>

          <div className="space-y-1.5 overflow-x-auto">
            {SUITS.map((suit) => (
              <div key={suit} className="grid grid-cols-13 gap-1 min-w-[420px]">
                {RANKS_DESC.map((rank) => {
                  const c = makeCardInt(rank, suit);
                  const owner = usedCards.get(c);
                  const isMine = owner === pickerTarget;
                  const blockedByOther = Boolean(owner && !isMine);
                  return (
                    <button
                      key={`${rank}${suit}`}
                      type="button"
                      disabled={blockedByOther}
                      onClick={() => handleCardPick(c)}
                      className={`py-2 rounded-md border text-[11px] font-mono font-bold flex flex-col items-center justify-center leading-none transition-colors ${
                        isMine
                          ? 'bg-emerald-950/80 border-emerald-500 text-white cursor-pointer'
                          : blockedByOther
                          ? 'bg-[#0b0d10] border-slate-800/50 text-slate-700 cursor-not-allowed opacity-40'
                          : 'bg-[#0e1219] border-slate-800 hover:border-slate-500 text-slate-200 cursor-pointer'
                      }`}
                    >
                      <span>{rank}</span>
                      <span className={`text-[10px] mt-0.5 ${blockedByOther ? 'text-slate-700' : SUIT_TEXT_CLASS[suit]}`}>
                        {SUIT_SYMBOLS[suit]}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
