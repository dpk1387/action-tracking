import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Coins,
  Layers,
  Share2,
  Check,
  Loader2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { normalizeHandForReplay } from '@/lib/handAnalytics';
import { shareHandClip } from '@/lib/shareHandClip';
import { getTableTheme, useTableAppearance } from '@/lib/tableAppearance';
import { useTheme } from '@/lib/ThemeContext';

const SUIT_SYMBOLS = { S: '♠', H: '♥', D: '♦', C: '♣' };
const SUIT_COLORS = {
  S: 'text-slate-100',
  H: 'text-rose-400',
  D: 'text-sky-400',
  C: 'text-emerald-400',
};

function fmtVal(amount, unit, bb, cur) {
  const n = Number(amount) || 0;
  if (unit === 'bb' && bb > 0) {
    const bbs = n / bb;
    return `${Number.isInteger(bbs) ? bbs : bbs.toFixed(1).replace(/\.0$/, '')} BB`;
  }
  const abs = Math.abs(n);
  const str = Number.isInteger(abs) ? abs.toLocaleString('en-US') : abs.toFixed(2).replace(/\.00$/, '');
  return `${n < 0 ? '-' : ''}${cur || ''}${str}`;
}

function ReplayCard({ card, compact = false, faceDown = false }) {
  if (faceDown || !card || card.hidden) {
    return (
      <div
        className={`${
          compact ? 'w-6 h-8' : 'w-9 h-13 sm:w-11 sm:h-15'
        } rounded-md bg-gradient-to-br from-slate-700 to-slate-900 border border-slate-600 shadow flex items-center justify-center transition-transform duration-200`}
      >
        <div className="w-3/5 h-3/5 rounded-sm border border-slate-500/40 bg-slate-800/80" />
      </div>
    );
  }
  const rank = card.rank === 'T' ? '10' : card.rank;
  const suit = String(card.suit || 'S').toUpperCase();
  return (
    <div
      className={`${
        compact ? 'w-7 h-9 text-xs' : 'w-10 h-14 sm:w-11 sm:h-15 text-sm'
      } rounded-md bg-[#12161f] border border-slate-500/70 shadow-md flex flex-col items-center justify-center font-mono font-bold leading-none select-none transition-all duration-200`}
    >
      <span className="text-white">{rank}</span>
      <span className={`${SUIT_COLORS[suit] || 'text-slate-200'} mt-0.5`}>
        {SUIT_SYMBOLS[suit] || suit}
      </span>
    </div>
  );
}

function seatCoords(idx, total) {
  const angle = Math.PI / 2 + (idx / Math.max(1, total)) * Math.PI * 2;
  const left = 50 + 42 * Math.cos(angle);
  const top = 50 + 37 * Math.sin(angle);
  return { left: `${left}%`, top: `${top}%` };
}

export default function HandReplayerModal({ hand, hands = null, initialIndex = 0, onClose }) {
  const { isLight } = useTheme();
  const [tableAppearance] = useTableAppearance();
  const feltTheme = useMemo(() => getTableTheme(tableAppearance.tableTheme, isLight), [tableAppearance.tableTheme, isLight]);
  const handList = useMemo(() => {
    if (Array.isArray(hands) && hands.length > 0) return hands;
    return hand ? [hand] : [];
  }, [hand, hands]);

  const [handIdx, setHandIdx] = useState(Math.max(0, Math.min(initialIndex, Math.max(0, handList.length - 1))));
  const activeRawHand = handList[handIdx] || hand || null;
  const replay = useMemo(() => normalizeHandForReplay(activeRawHand), [activeRawHand]);

  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [unit, setUnit] = useState('chips'); // 'chips' | 'bb'
  const [shareState, setShareState] = useState({ busy: false, path: null, copied: false, error: '' });

  const handleShareClip = async () => {
    if (!activeRawHand || shareState.busy) return;
    setShareState({ busy: true, path: null, copied: false, error: '' });
    try {
      const res = await shareHandClip({ hand: activeRawHand });
      if (!res.ok) {
        setShareState({ busy: false, path: null, copied: false, error: res.error || 'Share failed' });
      } else {
        setShareState({ busy: false, path: res.path, copied: res.copied, error: '' });
      }
    } catch {
      setShareState({ busy: false, path: null, copied: false, error: 'Share failed' });
    }
  };

  const frames = replay?.frames || [];
  const totalFrames = frames.length;
  const frame = frames[Math.min(frameIdx, Math.max(0, totalFrames - 1))] || null;

  // Reset timeline cleanly when switching hands
  useEffect(() => {
    setFrameIdx(0);
    setPlaying(true);
    setShareState({ busy: false, path: null, copied: false, error: '' });
  }, [handIdx, activeRawHand]);

  // Playback loop
  useEffect(() => {
    if (!playing || totalFrames <= 1) return;
    if (frameIdx >= totalFrames - 1) {
      setPlaying(false);
      return;
    }
    const intervalMs = Math.round(1050 / speed);
    const timer = setTimeout(() => {
      setFrameIdx((i) => Math.min(totalFrames - 1, i + 1));
    }, intervalMs);
    return () => clearTimeout(timer);
  }, [playing, frameIdx, totalFrames, speed]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => {
          if (!p && frameIdx >= totalFrames - 1) setFrameIdx(0);
          return !p;
        });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        setFrameIdx((i) => Math.min(totalFrames - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        setFrameIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frameIdx, totalFrames, onClose]);

  if (!replay || !frame) return null;

  const streetStops = ['preflop', 'flop', 'turn', 'river', 'showdown']
    .map((st) => ({
      street: st,
      idx: frames.findIndex((f) => f.street === st),
    }))
    .filter((s) => s.idx >= 0);

  const cur = replay.mode === 'cash' ? (replay.currency ?? '$') : '';
  const bb = replay.bigBlind || 0;
  const players = frame.players || [];
  const mainBoard = replay.boards?.[0] || [];
  const extraBoards = (replay.boards || []).slice(1);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-800 bg-[#10141b] text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 bg-[#141923] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>Hand #{replay.handNumber} Replayer</span>
                {replay.bombPot && (
                  <span className="text-[11px] font-semibold text-amber-300">
                    · {replay.doubleBoard ? 'Double Board Bomb Pot' : 'Bomb Pot'}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                {String(replay.variant || 'nlh').toUpperCase()}
                {bb > 0 ? ` · ${fmtVal(replay.smallBlind, 'chips', bb, cur)}/${fmtVal(bb, 'chips', bb, cur)}` : ''}
                {' · '}
                Frame {frameIdx + 1}/{totalFrames}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {handList.length > 1 && (
              <div className="flex items-center gap-1 bg-[#0b0e14] border border-slate-700 rounded-lg p-0.5 text-xs">
                <button
                  type="button"
                  disabled={handIdx <= 0}
                  onClick={() => setHandIdx((i) => Math.max(0, i - 1))}
                  className="p-1 rounded hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                  title="Previous hand"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="px-1.5 font-mono text-[11px] text-slate-300 tabular-nums">
                  {handIdx + 1}/{handList.length}
                </span>
                <button
                  type="button"
                  disabled={handIdx >= handList.length - 1}
                  onClick={() => setHandIdx((i) => Math.min(handList.length - 1, i + 1))}
                  className="p-1 rounded hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                  title="Next hand"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}

            {bb > 0 && (
              <button
                type="button"
                onClick={() => setUnit((u) => (u === 'chips' ? 'bb' : 'chips'))}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-amber-300 cursor-pointer flex items-center gap-1"
                title="Toggle Chips vs Big Blinds"
              >
                <Coins size={12} /> {unit === 'bb' ? 'BB' : 'Chips'}
              </button>
            )}

            <button
              type="button"
              onClick={handleShareClip}
              disabled={shareState.busy}
              className="px-2.5 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-xs font-semibold text-sky-300 cursor-pointer flex items-center gap-1 disabled:opacity-60"
              title="Share read-only hand clip link"
            >
              {shareState.busy ? <Loader2 size={12} className="animate-spin" /> : shareState.copied ? <Check size={12} /> : <Share2 size={12} />}
              {shareState.copied ? 'Copied!' : 'Share'}
            </button>

            {shareState.path && (
              <Link
                to={shareState.path}
                onClick={onClose}
                className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-mono text-sky-300"
              >
                Open Clip
              </Link>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer"
              aria-label="Close replayer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Felt Table */}
        <div className="p-3 sm:p-5 overflow-y-auto space-y-3 flex-1">
          <div className="relative w-full h-[340px] sm:h-[400px] rounded-3xl bg-[#0b1017] border border-slate-800 overflow-hidden shadow-inner">
            <div
              className="absolute inset-9 sm:inset-12 rounded-[999px] border-8 flex flex-col items-center justify-center p-4 text-center transition-all duration-300"
              style={{
                background: feltTheme.outerBg,
                borderColor: feltTheme.railBorder,
                boxShadow: feltTheme.railShadow,
              }}
            >
              <div className="text-[11px] uppercase tracking-wider font-mono text-emerald-200/80 mb-1.5">
                {frame.street} · Pot{' '}
                <span className="font-bold text-amber-300 tabular-nums">
                  {fmtVal(frame.potTotal, unit, bb, cur)}
                </span>
              </div>

              {/* Community Cards */}
              {frame.visibleCardCount > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-center gap-1.5">
                    {mainBoard.slice(0, frame.visibleCardCount).map((card, i) => (
                      <ReplayCard key={`b0_${i}`} card={card} compact={extraBoards.length > 0} />
                    ))}
                  </div>
                  {extraBoards.length > 0 && frame.visibleCardCount >= 3 && (
                    <div className="space-y-1">
                      {extraBoards.map((eb, eIdx) => (
                        <div key={eIdx} className="flex items-center justify-center gap-1">
                          <span className="text-[10px] font-mono text-emerald-200/70 mr-1">
                            B{eIdx + 2}
                          </span>
                          {eb.slice(0, frame.visibleCardCount).map((card, ci) => (
                            <ReplayCard key={`eb_${eIdx}_${ci}`} card={card} compact />
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="h-14 flex items-center justify-center text-xs text-emerald-200/50 italic">
                  Preflop Action
                </div>
              )}

              {/* Current event banner */}
              <div className="mt-2.5 px-3 py-1 rounded-lg bg-black/45 border border-emerald-500/25 text-xs font-medium text-emerald-100 max-w-xs truncate">
                {frame.label}
              </div>
            </div>

            {/* Radial Seats */}
            {players.map((p, idx) => {
              const coords = seatCoords(idx, players.length);
              const isActor = frame.actorId === p.id;
              const isDealer = p.seat === replay.buttonSeat;
              const holes = replay.holeCards[p.id] || [];
              const wonAmt = frame.street === 'showdown' ? (replay.wonByPid[p.id] || 0) : 0;

              return (
                <div
                  key={p.id}
                  style={{ left: coords.left, top: coords.top }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-10 transition-all duration-200"
                >
                  <div
                    className={`min-w-[96px] sm:min-w-[118px] rounded-xl px-2.5 py-1.5 border text-center shadow-lg transition-all duration-200 ${
                      wonAmt > 0
                        ? 'bg-emerald-950/90 border-emerald-400 ring-2 ring-emerald-400/40'
                        : isActor
                        ? 'bg-[#1a2738] border-amber-400 ring-2 ring-amber-400/40'
                        : p.folded
                        ? 'bg-[#11151d]/80 border-slate-800 opacity-50'
                        : 'bg-[#151a24]/95 border-slate-700'
                    }`}
                  >
                    {holes.length > 0 && (
                      <div className="flex items-center justify-center gap-0.5 mb-1">
                        {holes.map((c, ci) => (
                          <ReplayCard key={ci} card={c} compact faceDown={c.hidden} />
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-white">
                      {isDealer && (
                        <span className="w-4 h-4 rounded-full bg-amber-400 text-black text-[9px] font-black inline-flex items-center justify-center shrink-0">
                          D
                        </span>
                      )}
                      <span className="truncate max-w-[76px]">{p.name}</span>
                      {p.position && (
                        <span className="text-[9px] font-mono text-slate-400">{p.position}</span>
                      )}
                    </div>

                    <div className="text-[11px] font-mono text-emerald-300 font-semibold tabular-nums">
                      {fmtVal(p.stack, unit, bb, cur)}
                    </div>

                    {p.streetBet > 0 && (
                      <div className="mt-0.5 text-[10px] font-mono text-amber-300 tabular-nums">
                        {fmtVal(p.streetBet, unit, bb, cur)}
                      </div>
                    )}

                    {p.lastAction && (
                      <div
                        className={`mt-0.5 text-[9px] font-semibold truncate max-w-[106px] mx-auto ${
                          wonAmt > 0
                            ? 'text-emerald-300'
                            : p.folded
                            ? 'text-rose-400'
                            : 'text-slate-300'
                        }`}
                      >
                        {p.lastAction}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Street Jump Pills + Scrubber + Playback Controls */}
          <div className="rounded-xl bg-[#141923] border border-slate-800 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 flex items-center gap-1 mr-1">
                  <Layers size={12} /> Street:
                </span>
                {streetStops.map((st) => {
                  const active = frame.street === st.street;
                  return (
                    <button
                      key={st.street}
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setFrameIdx(st.idx);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#0b0e14] border border-slate-700 text-slate-400 hover:text-white'
                      }`}
                    >
                      {st.street}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1">
                {[0.75, 1, 1.5, 2].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSpeed(sp)}
                    className={`px-2 py-1 rounded text-[11px] font-mono font-bold cursor-pointer ${
                      speed === sp
                        ? 'bg-amber-500 text-black'
                        : 'bg-[#0b0e14] text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={Math.max(0, totalFrames - 1)}
              value={frameIdx}
              onChange={(e) => {
                setPlaying(false);
                setFrameIdx(Number(e.target.value));
              }}
              className="w-full accent-emerald-500 cursor-pointer"
            />

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setFrameIdx(0);
                }}
                className="p-2 rounded-lg bg-[#0b0e14] hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
                title="Reset to start"
              >
                <SkipBack size={15} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setFrameIdx((i) => Math.max(0, i - 1));
                }}
                className="px-3 py-2 rounded-lg bg-[#0b0e14] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer flex items-center gap-1"
              >
                <ChevronLeft size={15} /> Step
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!playing && frameIdx >= totalFrames - 1) setFrameIdx(0);
                  setPlaying((p) => !p);
                }}
                className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow"
              >
                {playing ? <Pause size={15} /> : <Play size={15} />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setFrameIdx((i) => Math.min(totalFrames - 1, i + 1));
                }}
                className="px-3 py-2 rounded-lg bg-[#0b0e14] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer flex items-center gap-1"
              >
                Step <ChevronRight size={15} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setFrameIdx(Math.max(0, totalFrames - 1));
                }}
                className="p-2 rounded-lg bg-[#0b0e14] hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
                title="Jump to showdown"
              >
                <SkipForward size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
