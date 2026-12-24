import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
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
  Trophy,
  Eye,
  Home,
} from 'lucide-react';
import { normalizeHandForReplay } from '@/lib/handAnalytics';
import { copyTextSafely } from '@/lib/shareHandClip';
import TableThemePicker from '@/components/poker/TableThemePicker';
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
          compact ? 'w-6 h-8' : 'w-10 h-14 sm:w-11 sm:h-15'
        } rounded-md bg-gradient-to-br from-slate-700 to-slate-900 border border-slate-600 shadow flex items-center justify-center`}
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
      } rounded-md bg-[#12161f] border border-slate-500/70 shadow-md flex flex-col items-center justify-center font-mono font-bold leading-none select-none`}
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

export default function HandClipView() {
  const { id } = useParams();
  const { isLight } = useTheme();
  const [tableAppearance, updateTableAppearance] = useTableAppearance();
  const feltTheme = useMemo(() => getTableTheme(tableAppearance.tableTheme, isLight), [tableAppearance.tableTheme, isLight]);
  const [clip, setClip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [unit, setUnit] = useState('chips');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch(`/api/clips/${encodeURIComponent(id || '')}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok || !data?.clip) {
          throw new Error(data?.error || 'Hand clip not found.');
        }
        if (active) {
          setClip(data.clip);
          setFrameIdx(0);
          setPlaying(true);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Hand clip not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const replay = useMemo(() => (clip?.hand ? normalizeHandForReplay(clip.hand) : null), [clip]);
  const frames = replay?.frames || [];
  const totalFrames = frames.length;
  const frame = frames[Math.min(frameIdx, Math.max(0, totalFrames - 1))] || null;

  useEffect(() => {
    if (!playing || totalFrames <= 1) return;
    if (frameIdx >= totalFrames - 1) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setFrameIdx((i) => Math.min(totalFrames - 1, i + 1));
    }, Math.round(1050 / speed));
    return () => clearTimeout(timer);
  }, [playing, frameIdx, totalFrames, speed]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === ' ') {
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
  }, [frameIdx, totalFrames]);

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(window.location.href);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#121417] text-white flex items-center justify-center p-6">
        <div className="w-8 h-8 border-4 border-[#2a2f37] border-t-emerald-400 rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !clip || !replay || !frame) {
    return (
      <div className="min-h-screen bg-[#121417] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-[#2a2f37] bg-[#1a1d22] p-6 text-center space-y-4 shadow-2xl">
          <div className="text-lg font-bold text-white">Hand Clip Unavailable</div>
          <p className="text-sm text-slate-400">
            {error || 'This shared hand link may have expired or been removed.'}
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            <Home size={15} /> Back to App
          </Link>
        </div>
      </div>
    );
  }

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
  const finalPot = frames[frames.length - 1]?.potTotal || 0;
  const winnerSummary = Object.entries(replay.wonByPid || {})
    .filter(([, amt]) => Number(amt) > 0)
    .map(([pid, amt]) => {
      const p = players.find((pl) => String(pl.id) === String(pid));
      return { name: p?.name || 'Winner', amount: Number(amt) };
    })
    .sort((a, b) => b.amount - a.amount);

  return (
    <div className="min-h-screen bg-[#121417] text-slate-100 p-3 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* Top Clip Banner */}
        <header className="rounded-2xl border border-[#2a2f37] bg-[#1a1d22] p-4 shadow-xl flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-emerald-600/20 border border-emerald-500/40 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                Shared Hand Clip
              </span>
              <span className="text-xs font-mono text-slate-400 inline-flex items-center gap-1">
                <Eye size={12} /> {clip.views || 1} view{(clip.views || 1) === 1 ? '' : 's'}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-black text-white truncate">
              {clip.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono">
              <span>{String(replay.variant || 'nlh').toUpperCase()}</span>
              {bb > 0 && (
                <span>
                  · Blinds {fmtVal(replay.smallBlind, 'chips', bb, cur)}/{fmtVal(bb, 'chips', bb, cur)}
                </span>
              )}
              <span>· Pot {fmtVal(finalPot, unit, bb, cur)}</span>
              {winnerSummary.length > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                  · <Trophy size={12} /> {winnerSummary[0].name} (+{fmtVal(winnerSummary[0].amount, unit, bb, cur)})
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <TableThemePicker
              variant="button"
              value={tableAppearance.tableTheme}
              onChange={(tid) => updateTableAppearance({ tableTheme: tid })}
            />
            {bb > 0 && (
              <button
                type="button"
                onClick={() => setUnit((u) => (u === 'chips' ? 'bb' : 'chips'))}
                className="px-3 py-2 rounded-xl bg-[#12161f] hover:bg-slate-800 border border-[#2a2f37] text-xs font-semibold text-amber-300 cursor-pointer flex items-center gap-1.5"
              >
                <Coins size={13} /> {unit === 'bb' ? 'BB' : 'Chips'}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow"
            >
              {copied ? <Check size={14} /> : <Share2 size={14} />}
              {copied ? 'Link Copied!' : 'Copy Link'}
            </button>
            <Link
              to="/"
              className="px-3 py-2 rounded-xl bg-[#12161f] hover:bg-slate-800 border border-[#2a2f37] text-xs font-semibold text-slate-200 flex items-center gap-1"
            >
              <Home size={13} /> App
            </Link>
          </div>
        </header>

        {/* Animated Replay Card */}
        <section className="rounded-2xl border border-[#2a2f37] bg-[#10141b] p-3 sm:p-5 shadow-2xl space-y-4">
          <div className="relative w-full h-[360px] sm:h-[430px] rounded-3xl bg-[#0b1017] border border-slate-800 overflow-hidden shadow-inner">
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

              <div className="mt-2.5 px-3 py-1 rounded-lg bg-black/45 border border-emerald-500/25 text-xs font-medium text-emerald-100 max-w-xs truncate">
                {frame.label}
              </div>
            </div>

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
                    className={`min-w-[96px] sm:min-w-[122px] rounded-xl px-2.5 py-1.5 border text-center shadow-lg transition-all duration-200 ${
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
                      <span className="truncate max-w-[78px]">{p.name}</span>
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
                        className={`mt-0.5 text-[9px] font-semibold truncate max-w-[108px] mx-auto ${
                          wonAmt > 0 ? 'text-emerald-300' : p.folded ? 'text-rose-400' : 'text-slate-300'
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

          {/* Controls */}
          <div className="rounded-xl bg-[#141923] border border-slate-800 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 flex items-center gap-1 mr-1">
                  <Layers size={12} /> Street:
                </span>
                {streetStops.map((st) => (
                  <button
                    key={st.street}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setFrameIdx(st.idx);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase cursor-pointer transition-colors ${
                      frame.street === st.street
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#0b0e14] border border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {st.street}
                  </button>
                ))}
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
              >
                <SkipForward size={15} />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
