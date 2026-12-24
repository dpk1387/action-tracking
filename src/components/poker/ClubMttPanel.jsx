import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Trophy,
  Play,
  Pause,
  FastForward,
  Shuffle,
  Trash2,
  Plus,
  RefreshCw,
  ArrowRight,
  Clock,
  Layers,
  Check,
  Copy,
  Award,
  DollarSign,
  Scale,
  Wallet,
  SlidersHorizontal,
} from 'lucide-react';
import { copyTextSafely } from '@/lib/shareHandClip';
import { saveBankrollEntry } from '@/lib/bankrollStore';

const PAYOUT_PRESETS = [
  { label: 'Winner Take All', pcts: [100] },
  { label: 'Top 2 (65/35)', pcts: [65, 35] },
  { label: 'Top 3 (50/30/20)', pcts: [50, 30, 20] },
  { label: 'Top 4 (45/25/18/12)', pcts: [45, 25, 18, 12] },
  { label: 'Top 5 (40/25/17/11/7)', pcts: [40, 25, 17, 11, 7] },
];

function ordinalPlace(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

function normalizePayoutList(list) {
  const positive = (list || [])
    .map((v) => Math.max(0, Number(v) || 0))
    .filter((v) => v > 0);
  if (positive.length === 0) return [100];
  const total = positive.reduce((s, v) => s + v, 0);
  if (total <= 0) return [100];
  const scaled = positive.map((v) => Math.round(((v / total) * 100) * 100) / 100);
  const sum = Math.round(scaled.reduce((s, v) => s + v, 0) * 100) / 100;
  const diff = Math.round((100 - sum) * 100) / 100;
  if (Math.abs(diff) > 0) scaled[0] = Math.round((scaled[0] + diff) * 100) / 100;
  return scaled;
}

function CustomPayoutEditor({ payouts, onChange, prizePool = 0 }) {
  const list = Array.isArray(payouts) && payouts.length > 0 ? payouts : [50, 30, 20];
  const sum = Math.round(list.reduce((s, v) => s + (Number(v) || 0), 0) * 100) / 100;
  const balanced = Math.abs(sum - 100) < 0.05;

  return (
    <div className="rounded-xl border border-emerald-500/30 bg-[#0d1218] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-300">
          Custom Payout Ladder ({list.length} {list.length === 1 ? 'Place' : 'Places'})
        </span>
        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
              balanced
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-950/60 border-amber-500/40 text-amber-300'
            }`}
          >
            Total: {sum}%
          </span>
          {!balanced && (
            <button
              type="button"
              onClick={() => onChange(normalizePayoutList(list))}
              className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-white cursor-pointer"
            >
              Normalize 100%
            </button>
          )}
          {list.length < 15 && (
            <button
              type="button"
              onClick={() => onChange([...list, 0])}
              className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#1a1d22] hover:bg-slate-800 border border-[#2a2f37] text-sky-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus size={10} /> Add Place
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        {PAYOUT_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => onChange([...preset.pcts])}
            className="px-2 py-0.5 rounded bg-[#161a22] hover:bg-[#1f2530] border border-[#2a2f37] text-[10px] text-slate-300 cursor-pointer"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {list.map((pct, idx) => {
          const estCash = prizePool > 0 ? Math.round(((prizePool * (Number(pct) || 0)) / 100) * 100) / 100 : null;
          return (
            <div
              key={idx}
              className="flex items-center gap-2 rounded-lg bg-[#12161f] border border-[#2a2f37] px-2.5 py-1.5"
            >
              <span className="text-[11px] font-bold text-amber-300 w-8 shrink-0">
                {ordinalPlace(idx + 1)}
              </span>
              <div className="flex items-center gap-1 flex-1 min-w-0">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={pct}
                  onChange={(e) => {
                    const next = [...list];
                    next[idx] = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                    onChange(next);
                  }}
                  className="w-full rounded bg-[#0b0e14] border border-[#2a2f37] px-2 py-1 text-xs font-mono text-white text-right focus:outline-none focus:border-emerald-400"
                />
                <span className="text-[11px] text-slate-400">%</span>
              </div>
              {estCash != null && (
                <span className="text-[10px] font-mono text-emerald-300 shrink-0">
                  ${estCash.toLocaleString()}
                </span>
              )}
              {list.length > 1 && (
                <button
                  type="button"
                  onClick={() => onChange(list.filter((_, i) => i !== idx))}
                  className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                  title="Remove place"
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {!balanced && (
        <p className="text-[10px] text-amber-300/90">
          Percentages will be automatically normalized to 100% when saved.
        </p>
      )}
    </div>
  );
}

function formatCountdown(ms) {
  if (ms == null) return '--:--';
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function ClubMttPanel({ playerId, playerName, onOpenTable }) {
  const [mtts, setMtts] = useState([]);
  const [leagues, setLeagues] = useState([]);
  const [selectedCode, setSelectedCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');
  const [showIcm, setShowIcm] = useState(false);
  const [editingPayouts, setEditingPayouts] = useState(false);
  const [editStyle, setEditStyle] = useState('standard');
  const [editCustomPayouts, setEditCustomPayouts] = useState([50, 30, 20]);
  const [loggedBankrollCode, setLoggedBankrollCode] = useState('');
  const [now, setNow] = useState(Date.now());

  const [form, setForm] = useState({
    name: 'Sunday Club Championship',
    variant: 'nlh',
    seatsPerTable: 6,
    startingStack: 10000,
    buyInAmount: 100,
    bountyAmount: 0,
    payoutStyle: 'standard',
    customPayouts: [50, 30, 20],
    leagueCode: '',
    levelMinutes: 10,
  });

  const fetchMtts = useCallback(async () => {
    try {
      const res = await fetch('/api/club/mtts');
      const data = await res.json().catch(() => ({}));
      if (data?.ok && Array.isArray(data.mtts)) {
        setMtts(data.mtts);
        if (selectedCode && !data.mtts.some((m) => m.code === selectedCode)) {
          setSelectedCode('');
        }
      }
    } catch {
      // Transient polling error
    } finally {
      setLoading(false);
    }
  }, [selectedCode]);

  const fetchLeagues = useCallback(async () => {
    try {
      const res = await fetch('/api/club/leagues');
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data?.leagues)) {
        setLeagues(data.leagues);
      }
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    fetchMtts();
    fetchLeagues();
    const poll = setInterval(fetchMtts, 3500);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [fetchMtts, fetchLeagues]);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3200);
  };

  const selected = mtts.find((m) => m.code === selectedCode) || null;

  const callAction = async (url, options = {}, successMsg = '') => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Request failed.');
        return null;
      }
      await fetchMtts();
      if (successMsg) flash(successMsg);
      return data;
    } catch {
      setError('Network error while contacting server.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const payload = {
      hostId: playerId,
      hostName: playerName || 'Host',
      ...form,
      customPayouts:
        form.payoutStyle === 'custom' ? normalizePayoutList(form.customPayouts) : undefined,
      leagueCode: form.leagueCode || null,
    };
    const data = await callAction(
      '/api/club/mtts',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      'Multi-Table Tournament created!'
    );
    if (data?.mtt?.code) {
      setShowCreate(false);
      setSelectedCode(data.mtt.code);
      setEditingPayouts(false);
    }
  };

  const handleCopyCode = async (code) => {
    const ok = await copyTextSafely(code);
    if (ok) {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(''), 1800);
    }
  };

  const handleSaveToBankroll = async (mtt) => {
    const buyIn = Number(mtt.buyInAmount) || 0;
    let cashOut = 0;
    let finishRank = null;
    if (mtt.winner && (mtt.winner.playerId === playerId || mtt.winner.playerName === playerName)) {
      cashOut = Number(mtt.winner.payoutAmount) || 0;
      finishRank = 1;
    } else {
      const el = (mtt.eliminations || []).find(
        (e) => e.playerId === playerId || e.playerName === playerName
      );
      if (el) {
        cashOut = Number(el.payoutAmount) || 0;
        finishRank = el.place;
      }
    }
    await saveBankrollEntry({
      externalKey: `mtt:${mtt.code}:${playerId}`,
      title: mtt.name,
      source: 'club_mtt',
      buyIn,
      cashOut,
      net: Math.round((cashOut - buyIn) * 100) / 100,
      playedAt: mtt.updatedAt || Date.now(),
      finishRank,
      fieldSize: mtt.totalRegistered,
      notes: mtt.icmDeal ? 'Club MTT (ICM Deal)' : `Club MTT · ${mtt.code}`,
    });
    setLoggedBankrollCode(mtt.code);
    flash('Saved your MTT result to Bankroll & Profile!');
  };

  return (
    <div className="space-y-4">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers size={15} className="text-sky-400" /> Multi-Table Club Tournaments
          </h3>
          <p className="text-[11px] text-slate-400">
            Synced clock, auto table balancing, payout ladders, Final Table ICM deals &amp; automatic League Elo sync.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => { fetchMtts(); fetchLeagues(); }}
            className="p-2 rounded-lg bg-[#121417] hover:bg-slate-800 border border-[#2a2f37] text-slate-300 cursor-pointer"
            title="Refresh tournaments"
          >
            <RefreshCw size={13} />
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={13} /> {showCreate ? 'Cancel' : 'New MTT'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {/* Create MTT form */}
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-sky-500/35 bg-[#12161f] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                Tournament Name
              </label>
              <input
                type="text"
                maxLength={48}
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-lg bg-[#0d1016] border border-[#2a2f37] px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                Variant
              </label>
              <select
                value={form.variant}
                onChange={(e) => setForm((f) => ({ ...f, variant: e.target.value }))}
                className="w-full rounded-lg bg-[#0d1016] border border-[#2a2f37] px-3 py-2 text-xs text-white"
              >
                <option value="nlh">No-Limit Hold&apos;em</option>
                <option value="plo">Pot-Limit Omaha (4-card)</option>
                <option value="plo5">5-Card PLO</option>
                <option value="short_deck">Short Deck</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                Seats Per Table
              </label>
              <select
                value={form.seatsPerTable}
                onChange={(e) => setForm((f) => ({ ...f, seatsPerTable: Number(e.target.value) }))}
                className="w-full rounded-lg bg-[#0d1016] border border-[#2a2f37] px-3 py-2 text-xs text-white"
              >
                {[2, 4, 6, 8, 9].map((n) => (
                  <option key={n} value={n}>
                    {n}-max tables
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                Starting Stack
              </label>
              <input
                type="number"
                min={500}
                step={500}
                value={form.startingStack}
                onChange={(e) => setForm((f) => ({ ...f, startingStack: Number(e.target.value) }))}
                className="w-full rounded-lg bg-[#0d1016] border border-[#2a2f37] px-3 py-2 text-xs font-mono text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                Level Length (mins)
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={form.levelMinutes}
                onChange={(e) => setForm((f) => ({ ...f, levelMinutes: Number(e.target.value) }))}
                className="w-full rounded-lg bg-[#0d1016] border border-[#2a2f37] px-3 py-2 text-xs font-mono text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                Buy-In ($)
              </label>
              <input
                type="number"
                min={0}
                value={form.buyInAmount}
                onChange={(e) => setForm((f) => ({ ...f, buyInAmount: Number(e.target.value) }))}
                className="w-full rounded-lg bg-[#0d1016] border border-[#2a2f37] px-3 py-2 text-xs font-mono text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                Payout Style
              </label>
              <select
                value={form.payoutStyle}
                onChange={(e) => setForm((f) => ({ ...f, payoutStyle: e.target.value }))}
                className="w-full rounded-lg bg-[#0d1016] border border-[#2a2f37] px-3 py-2 text-xs text-white"
              >
                <option value="standard">Standard (WSOP Scaling)</option>
                <option value="top_heavy">Top-Heavy</option>
                <option value="flat">Flat / Wider ITM</option>
                <option value="custom">Custom Payout Ladder</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                Bounty ($) (0 = freezeout)
              </label>
              <input
                type="number"
                min={0}
                value={form.bountyAmount}
                onChange={(e) => setForm((f) => ({ ...f, bountyAmount: Number(e.target.value) }))}
                className="w-full rounded-lg bg-[#0d1016] border border-[#2a2f37] px-3 py-2 text-xs font-mono text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                Auto-Record to Club League
              </label>
              <select
                value={form.leagueCode}
                onChange={(e) => setForm((f) => ({ ...f, leagueCode: e.target.value }))}
                className="w-full rounded-lg bg-[#0d1016] border border-[#2a2f37] px-3 py-2 text-xs text-white"
              >
                <option value="">None (standalone)</option>
                {leagues.map((lg) => (
                  <option key={lg.code} value={lg.code}>
                    {lg.name} ({lg.code})
                  </option>
                ))}
              </select>
            </div>

            {form.payoutStyle === 'custom' && (
              <div className="sm:col-span-2">
                <CustomPayoutEditor
                  payouts={form.customPayouts}
                  onChange={(next) => setForm((f) => ({ ...f, customPayouts: next }))}
                  prizePool={
                    (Number(form.buyInAmount) || 0) * Math.max(form.customPayouts?.length || 3, form.seatsPerTable || 6)
                  }
                />
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              Create Multi-Table Tournament
            </button>
          </div>
        </form>
      )}

      {/* Detail view for selected MTT */}
      {selected ? (
        <div className="rounded-xl border border-[#2a2f37] bg-[#121417] p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2a2f37] pb-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setSelectedCode(''); setShowIcm(false); setEditingPayouts(false); }}
                  className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
                >
                  All MTTs
                </button>
                <span className="text-slate-600">/</span>
                <span className="text-sm font-bold text-white">{selected.name}</span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(selected.code)}
                  className="px-2 py-0.5 rounded bg-[#1a1d22] border border-[#2a2f37] text-[10px] font-mono text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  {selected.code} {copiedCode === selected.code ? <Check size={10} /> : <Copy size={10} />}
                </button>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                    selected.status === 'final_table'
                      ? 'bg-amber-500/20 border border-amber-400/50 text-amber-200'
                      : selected.status === 'running'
                      ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200'
                      : selected.status === 'finished'
                      ? 'bg-purple-500/20 border border-purple-400/50 text-purple-200'
                      : 'bg-sky-500/20 border border-sky-400/50 text-sky-200'
                  }`}
                >
                  {selected.status.replace('_', ' ')}
                </span>
                {selected.leagueCode && (
                  <span className="px-2 py-0.5 rounded bg-indigo-950/70 border border-indigo-500/40 text-[10px] font-bold text-indigo-200 inline-flex items-center gap-1">
                    <Award size={10} /> League {selected.leagueCode}
                    {selected.leagueRecordedEventId ? ' · Synced' : ''}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-400 font-mono flex flex-wrap gap-x-3 gap-y-1">
                <span>{selected.totalRemaining}/{selected.totalRegistered} players</span>
                <span>{selected.seatsPerTable}-max tables</span>
                <span>Stack {selected.startingStack.toLocaleString()}</span>
                {selected.prizePool > 0 && (
                  <span className="text-emerald-300 font-bold">
                    Prize Pool ${selected.prizePool.toLocaleString()}
                  </span>
                )}
              </div>
            </div>

            {/* Synced Blind Clock */}
            {(selected.status === 'running' || selected.status === 'final_table') && (
              <div className="rounded-xl bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center justify-end gap-1">
                  <Clock size={10} /> Synced Level {selected.levelIndex + 1}
                  {selected.paused && <span className="text-amber-300 font-bold">· PAUSED</span>}
                </div>
                <div className="font-mono text-base font-black text-amber-300 tabular-nums">
                  {selected.paused
                    ? formatCountdown(selected.pausedLevelRemainingMs)
                    : formatCountdown(selected.levelEndsAt ? selected.levelEndsAt - now : null)}
                </div>
                <div className="text-[10px] font-mono text-emerald-300">
                  {selected.currentLevel?.type === 'break' || selected.currentLevel?.type === 'color_up'
                    ? (selected.currentLevel?.isColorUp ? 'Color-Up Break' : 'Break')
                    : `${selected.currentLevel?.smallBlind}/${selected.currentLevel?.bigBlind}${Number(selected.currentLevel?.ante) > 0 ? ` (BBA ${selected.currentLevel.ante})` : ''}`}
                </div>
              </div>
            )}
          </div>

          {/* Winner & Completion Banner */}
          {selected.winner && (
            <div className="rounded-xl border border-amber-400/50 bg-amber-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-amber-200 font-bold text-sm">
                  <Trophy size={16} className="text-amber-400" />
                  Champion: {selected.winner.playerName}
                  {selected.icmDeal && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[9px] uppercase font-bold">
                      ICM Deal
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono text-amber-300/90">
                  {selected.winner.stack.toLocaleString()} chips
                  {selected.winner.payoutAmount > 0 ? ` · Won $${selected.winner.payoutAmount.toLocaleString()}` : ''}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveToBankroll(selected)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wallet size={12} />
                  {loggedBankrollCode === selected.code ? 'Saved to Bankroll' : 'Save to Bankroll'}
                </button>
                {selected.hostId === playerId && selected.leagueCode && !selected.leagueRecordedEventId && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      callAction(
                        `/api/club/mtts/${selected.code}/record-league`,
                        { method: 'POST', body: JSON.stringify({ hostId: playerId, leagueCode: selected.leagueCode }) },
                        'Recorded MTT results to league!'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Award size={12} /> Record to League
                  </button>
                )}
              </div>
            </div>
          )}

          {/* My Assigned Table quick jump */}
          {selected.playerTableMap?.[playerId] && selected.status !== 'finished' && (
            <button
              type="button"
              onClick={() => onOpenTable?.(selected.playerTableMap[playerId])}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow"
            >
              Go to Your Assigned Table ({selected.playerTableMap[playerId]}) <ArrowRight size={14} />
            </button>
          )}

          {/* Controls row */}
          <div className="flex flex-wrap items-center gap-2">
            {selected.status === 'lobby' && (
              <>
                {selected.registeredPlayers.some((p) => p.id === playerId) ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      callAction(
                        `/api/club/mtts/${selected.code}/unregister`,
                        { method: 'POST', body: JSON.stringify({ playerId }) },
                        'Unregistered.'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#1a1d22] hover:bg-slate-800 border border-[#2a2f37] text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    Leave Registration
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      callAction(
                        `/api/club/mtts/${selected.code}/register`,
                        { method: 'POST', body: JSON.stringify({ playerId, playerName: playerName || 'Player' }) },
                        'Registered for tournament!'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
                  >
                    Register to Play
                  </button>
                )}

                {selected.hostId === playerId && (
                  <button
                    type="button"
                    disabled={busy || selected.registeredPlayers.length < 2}
                    onClick={() =>
                      callAction(
                        `/api/club/mtts/${selected.code}/start`,
                        { method: 'POST', body: JSON.stringify({ hostId: playerId }) },
                        'Tournament launched across tables!'
                      )
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play size={13} /> Launch Tournament
                  </button>
                )}
              </>
            )}

            {selected.hostId === playerId && (selected.status === 'running' || selected.status === 'final_table') && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callAction(
                      `/api/club/mtts/${selected.code}/toggle-pause`,
                      { method: 'POST', body: JSON.stringify({ hostId: playerId }) }
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#1a1d22] hover:bg-slate-800 border border-[#2a2f37] text-xs font-semibold text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  {selected.paused ? <Play size={12} /> : <Pause size={12} />}
                  {selected.paused ? 'Resume Clock' : 'Pause Clock'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callAction(
                      `/api/club/mtts/${selected.code}/next-level`,
                      { method: 'POST', body: JSON.stringify({ hostId: playerId }) },
                      'Advanced blind level on all tables.'
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#1a1d22] hover:bg-slate-800 border border-[#2a2f37] text-xs font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <FastForward size={12} /> Next Level
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callAction(
                      `/api/club/mtts/${selected.code}/balance`,
                      { method: 'POST', body: JSON.stringify({ hostId: playerId }) },
                      'Table balancing checked.'
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-xs font-semibold text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Shuffle size={12} /> Rebalance Tables
                </button>
                {selected.icmPreview?.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setShowIcm((v) => !v)}
                    className="px-3 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/40 text-xs font-semibold text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Scale size={12} /> ICM Chop
                  </button>
                )}
              </>
            )}

            {/* Host league link selector while not finished */}
            {selected.hostId === playerId && selected.status !== 'finished' && leagues.length > 0 && (
              <select
                value={selected.leagueCode || ''}
                onChange={(e) =>
                  callAction(
                    `/api/club/mtts/${selected.code}/link-league`,
                    { method: 'POST', body: JSON.stringify({ hostId: playerId, leagueCode: e.target.value || null }) },
                    e.target.value ? `Linked to league ${e.target.value}` : 'League unlinked.'
                  )
                }
                className="rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-[11px] text-slate-200"
                title="Auto-record results to a Club League when tournament ends"
              >
                <option value="">No League Linked</option>
                {leagues.map((lg) => (
                  <option key={lg.code} value={lg.code}>
                    Link: {lg.name}
                  </option>
                ))}
              </select>
            )}

            {selected.hostId === playerId && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const res = await callAction(
                    `/api/club/mtts/${selected.code}?hostId=${encodeURIComponent(playerId)}`,
                    { method: 'DELETE' },
                    'Tournament deleted.'
                  );
                  if (res) setSelectedCode('');
                }}
                className="ml-auto px-2.5 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/40 text-xs font-semibold text-rose-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 size={12} /> Delete
              </button>
            )}
          </div>

          {/* Final Table ICM Deal Calculator */}
          {showIcm && selected.icmPreview?.length >= 2 && (
            <div className="rounded-xl border border-amber-500/40 bg-[#1a1712] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                  <Scale size={14} className="text-amber-400" /> Final Table ICM Chop Calculator
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const out = await callAction(
                      `/api/club/mtts/${selected.code}/icm-deal`,
                      { method: 'POST', body: JSON.stringify({ hostId: playerId }) },
                      'ICM deal executed & payouts finalized!'
                    );
                    if (out?.ok) setShowIcm(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
                >
                  Execute ICM Deal
                </button>
              </div>
              <div className="overflow-x-auto rounded-lg border border-amber-500/20">
                <table className="w-full text-xs">
                  <thead className="bg-black/30 text-amber-200/80 text-[10px] uppercase">
                    <tr>
                      <th className="py-1.5 px-2.5 text-left">Player</th>
                      <th className="py-1.5 px-2.5 text-right">Stack</th>
                      <th className="py-1.5 px-2.5 text-right">ICM Deal</th>
                      <th className="py-1.5 px-2.5 text-right">Chip Chop</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.icmPreview.map((row) => (
                      <tr key={row.playerId} className="border-t border-amber-500/15">
                        <td className="py-1.5 px-2.5 font-semibold text-white">{row.playerName}</td>
                        <td className="py-1.5 px-2.5 font-mono text-right text-slate-300">
                          {row.stack.toLocaleString()}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-right font-bold text-emerald-300">
                          ${row.icmAmount.toLocaleString()}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-right text-slate-400">
                          ${row.chipChopAmount.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Prize Pool & Payout Ladder */}
          {(selected.payouts?.length > 0 || (selected.hostId === playerId && selected.status !== 'finished')) && (
            <div className="rounded-xl border border-[#2a2f37] bg-[#16191e] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <DollarSign size={11} className="text-emerald-400" /> Payout Ladder (
                  {selected.payoutStyle === 'custom' ? 'Custom' : (selected.payoutStyle || 'standard').replace('_', ' ')})
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-emerald-300 font-mono">
                    {selected.payouts?.length || 0} ITM · Pool ${selected.prizePool.toLocaleString()}
                  </span>
                  {selected.hostId === playerId &&
                    selected.status !== 'finished' &&
                    !(selected.eliminations || []).some((e) => (Number(e.payoutAmount) || 0) > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!editingPayouts) {
                            setEditStyle(selected.payoutStyle || 'standard');
                            const seed =
                              selected.payoutStyle === 'custom' && selected.customPayouts?.length
                                ? selected.customPayouts
                                : selected.payouts?.length
                                ? selected.payouts.map((p) => p.percent)
                                : [50, 30, 20];
                            setEditCustomPayouts([...seed]);
                          }
                          setEditingPayouts((v) => !v);
                        }}
                        className="px-2 py-0.5 rounded bg-[#1a1d22] hover:bg-slate-800 border border-[#2a2f37] text-[10px] text-sky-300 inline-flex items-center gap-1 normal-case tracking-normal cursor-pointer"
                      >
                        <SlidersHorizontal size={10} />
                        {editingPayouts ? 'Close' : 'Customize Ladder'}
                      </button>
                    )}
                </div>
              </div>

              {editingPayouts ? (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {[
                      { id: 'standard', label: 'Standard' },
                      { id: 'top_heavy', label: 'Top-Heavy' },
                      { id: 'flat', label: 'Flat / Wide' },
                      { id: 'custom', label: 'Custom Ladder' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setEditStyle(opt.id);
                          if (opt.id === 'custom' && (!editCustomPayouts || editCustomPayouts.length === 0)) {
                            setEditCustomPayouts(
                              selected.payouts?.length ? selected.payouts.map((p) => p.percent) : [50, 30, 20]
                            );
                          }
                        }}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                          editStyle === opt.id
                            ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                            : 'bg-[#121417] border-[#2a2f37] text-slate-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {editStyle === 'custom' && (
                    <CustomPayoutEditor
                      payouts={editCustomPayouts}
                      onChange={setEditCustomPayouts}
                      prizePool={selected.prizePool}
                    />
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingPayouts(false)}
                      className="px-3 py-1.5 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs font-semibold text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        const out = await callAction(
                          `/api/club/mtts/${selected.code}/payouts`,
                          {
                            method: 'POST',
                            body: JSON.stringify({
                              hostId: playerId,
                              payoutStyle: editStyle,
                              customPayouts:
                                editStyle === 'custom' ? normalizePayoutList(editCustomPayouts) : undefined,
                            }),
                          },
                          'Payout ladder updated!'
                        );
                        if (out?.ok) setEditingPayouts(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      Save Payout Ladder
                    </button>
                  </div>
                </div>
              ) : selected.payouts?.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selected.payouts.map((p) => (
                    <div
                      key={p.place}
                      className="px-2.5 py-1 rounded-lg bg-[#121417] border border-[#2a2f37] text-[11px] font-mono"
                    >
                      <span className="text-slate-400">#{p.place}</span>{' '}
                      <span className="text-emerald-300 font-bold">${p.amount.toLocaleString()}</span>{' '}
                      <span className="text-slate-500 text-[10px]">({p.percent}%)</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  {selected.buyInAmount <= 0
                    ? 'Set a buy-in amount when creating an MTT to calculate cash payouts, or configure a custom ladder preset.'
                    : 'Payout rows will appear once at least 1 player is registered.'}
                </p>
              )}
            </div>
          )}

          {/* Lobby Registered Players OR Live Tables Grid */}
          {selected.status === 'lobby' ? (
            <div className="space-y-2">
              <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                Registered Players ({selected.registeredPlayers.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selected.registeredPlayers.map((p) => (
                  <span
                    key={p.id}
                    className="px-2.5 py-1 rounded-lg bg-[#1a1d22] border border-[#2a2f37] text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    <Users size={11} className="text-emerald-400" /> {p.name}
                    {p.id === selected.hostId && (
                      <span className="text-[9px] text-amber-300 font-bold">HOST</span>
                    )}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                Share code <span className="font-mono text-sky-300">{selected.code}</span> so friends can register before launch. Tables balance automatically once running.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Active Tables */}
              <div className="space-y-2">
                <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                  Tables ({selected.activeTableCount} active)
                </div>
                <div className="space-y-2">
                  {selected.tables.map((t) => (
                    <div
                      key={t.code}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                        t.broken
                          ? 'bg-[#0e1013] border-[#22262c] opacity-55'
                          : 'bg-[#1a1d22] border-[#2a2f37]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white flex items-center gap-2">
                          <span>Table {t.tableNumber}</span>
                          <span className="font-mono text-[10px] text-slate-400">{t.code}</span>
                          {t.broken && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[9px] font-bold uppercase text-slate-400">
                              Broken
                            </span>
                          )}
                          {!t.broken && t.midHand && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-[9px] font-bold uppercase text-emerald-300">
                              In Hand
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {t.seatedCount}/{t.maxSeats} seated · Hand #{t.handCounter}
                        </div>
                      </div>
                      {!t.broken && (
                        <button
                          type="button"
                          onClick={() => onOpenTable?.(t.code)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-bold text-emerald-300 cursor-pointer shrink-0"
                        >
                          Open
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Balance / Break Move Log */}
              <div className="space-y-2">
                <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                  Tournament Move Log
                </div>
                <div className="max-h-56 overflow-y-auto rounded-xl border border-[#2a2f37] bg-[#16191e] p-2.5 space-y-1.5">
                  {selected.moveLog.map((ev) => (
                    <div key={ev.id} className="text-[11px] text-slate-300 flex items-start gap-2">
                      <span
                        className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                          ev.kind === 'break' || ev.kind === 'balance'
                            ? 'bg-sky-400'
                            : ev.kind === 'final_table' || ev.kind === 'finish' || ev.kind === 'deal'
                            ? 'bg-amber-400'
                            : ev.kind === 'league'
                            ? 'bg-indigo-400'
                            : ev.kind === 'elimination'
                            ? 'bg-rose-400'
                            : 'bg-emerald-400'
                        }`}
                      />
                      <span>{ev.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Standings */}
          {selected.standings.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                Chip Standings
              </div>
              <div className="overflow-x-auto rounded-xl border border-[#2a2f37]">
                <table className="w-full text-xs">
                  <thead className="bg-[#1a1d22] text-slate-400 text-[10px] uppercase">
                    <tr>
                      <th className="py-1.5 px-2.5 text-left">#</th>
                      <th className="py-1.5 px-2.5 text-left">Player</th>
                      <th className="py-1.5 px-2.5 text-left">Table</th>
                      <th className="py-1.5 px-2.5 text-right">Stack</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.standings.map((row, idx) => (
                      <tr key={row.id} className="border-t border-[#22262c]">
                        <td className="py-1.5 px-2.5 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-1.5 px-2.5 font-semibold text-white">{row.name}</td>
                        <td className="py-1.5 px-2.5 font-mono text-sky-300">T{row.tableNumber}</td>
                        <td className="py-1.5 px-2.5 font-mono text-right text-emerald-300 tabular-nums">
                          {row.stack.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* MTT Directory List */
        <div className="space-y-2">
          {loading ? (
            <div className="text-xs text-slate-400 py-6 text-center">Loading tournaments...</div>
          ) : mtts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2a2f37] p-6 text-center space-y-2">
              <div className="text-xs font-semibold text-slate-300">No multi-table tournaments yet</div>
              <p className="text-[11px] text-slate-500">
                Click &ldquo;New MTT&rdquo; above to launch a multi-table tournament with automatic balancing, payout ladders, ICM deals, and Club League sync.
              </p>
            </div>
          ) : (
            mtts.map((m) => (
              <div
                key={m.code}
                onClick={() => setSelectedCode(m.code)}
                className="rounded-xl border border-[#2a2f37] bg-[#121417] hover:border-sky-500/50 p-3.5 cursor-pointer transition-colors flex flex-wrap items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{m.name}</span>
                    <span className="text-[10px] font-mono text-sky-300">{m.code}</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#1a1d22] border border-[#2a2f37] text-[9px] font-bold uppercase text-slate-300">
                      {m.status.replace('_', ' ')}
                    </span>
                    {m.leagueCode && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-950/70 border border-indigo-500/40 text-[9px] font-bold text-indigo-200">
                        {m.leagueCode}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {m.totalRemaining}/{m.totalRegistered} players · {m.seatsPerTable}-max
                    {m.prizePool > 0 ? ` · Pool $${m.prizePool.toLocaleString()}` : ''}
                    {m.activeTableCount ? ` · ${m.activeTableCount} table${m.activeTableCount === 1 ? '' : 's'}` : ''}
                  </div>
                </div>
                <span className="text-xs font-semibold text-sky-300 inline-flex items-center gap-1">
                  Open <ArrowRight size={13} />
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
