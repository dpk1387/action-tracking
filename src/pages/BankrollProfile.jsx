import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  Wallet,
  Plus,
  Trash2,
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  Check,
  Award,
  Layers,
  User,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { db } from '@/api/base44Client';
import {
  BANKROLL_SOURCES,
  buildUnifiedBankroll,
  deleteBankrollEntry,
  getSourceMeta,
  saveBankrollEntry,
  setPlayerAliases,
  subscribeBankroll,
  syncRemoteBankrollEntries,
} from '@/lib/bankrollStore';
import { subscribeCompletedSessions, getCompletedSessions } from '@/lib/completedSessionsStore';
import { subscribeBotsSessions, getBotsSessions } from '@/lib/botsSessionsStore';
import { listCustomBots, subscribeCustomBots } from '@/lib/customBotsStore';

function fmtSigned(n) {
  const val = Math.round((Number(n) || 0) * 100) / 100;
  const abs = Math.abs(val).toLocaleString(undefined, {
    minimumFractionDigits: Math.abs(val - Math.round(val)) > 0.005 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${val >= 0 ? '+' : '-'}$${abs}`;
}

function fmtMoney(n) {
  const val = Math.max(0, Number(n) || 0);
  return `$${val.toLocaleString(undefined, {
    minimumFractionDigits: Math.abs(val - Math.round(val)) > 0.005 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function EquityCurve({ points }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!points || points.length === 0) {
    return (
      <div className="h-52 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2a2f37] bg-[#121417] text-center p-6">
        <TrendingUp size={24} className="text-slate-600 mb-2" />
        <p className="text-sm font-semibold text-slate-300">No profit curve yet</p>
        <p className="text-xs text-slate-500 mt-1 max-w-xs">
          Log a session, play a Bot cash game, set your player name to match Live Games, or save a finished Club MTT.
        </p>
      </div>
    );
  }

  const w = 720;
  const h = 220;
  const padX = 44;
  const padY = 24;
  const chartW = w - padX * 2;
  const chartH = h - padY * 2;

  const data = [{ idx: -1, title: 'Start', cumulative: 0, net: 0, playedAt: points[0].playedAt }, ...points];
  const values = data.map((d) => d.cumulative);
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const span = Math.max(10, rawMax - rawMin);
  const yMin = rawMin - span * 0.12;
  const yMax = rawMax + span * 0.12;

  const xOf = (i) => padX + (data.length <= 1 ? 0 : (i / (data.length - 1)) * chartW);
  const yOf = (v) => padY + ((yMax - v) / (yMax - yMin)) * chartH;

  const zeroY = yOf(0);
  const finalNet = data[data.length - 1].cumulative;
  const lineColor = finalNet >= 0 ? '#10b981' : '#f43f5e';
  const fillColor = finalNet >= 0 ? 'rgba(16, 185, 129, 0.16)' : 'rgba(244, 63, 94, 0.16)';

  const linePath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(d.cumulative).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${xOf(data.length - 1).toFixed(1)} ${zeroY.toFixed(1)} L ${xOf(0).toFixed(1)} ${zeroY.toFixed(1)} Z`;

  const active = hoverIdx != null && data[hoverIdx] ? data[hoverIdx] : null;

  return (
    <div className="relative rounded-xl border border-[#2a2f37] bg-[#121417] p-3">
      {active && (
        <div className="absolute top-3 right-3 rounded-lg border border-[#2a2f37] bg-[#1a1d22]/95 px-2.5 py-1.5 text-[11px] shadow-lg pointer-events-none z-10">
          <div className="font-bold text-white truncate max-w-[180px]">{active.title}</div>
          <div className="font-mono flex items-center gap-2 mt-0.5">
            <span className={active.cumulative >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
              Total {fmtSigned(active.cumulative)}
            </span>
            {active.idx >= 0 && (
              <span className={active.net >= 0 ? 'text-emerald-400/80' : 'text-rose-400/80'}>
                ({fmtSigned(active.net)})
              </span>
            )}
          </div>
        </div>
      )}
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-52 overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Zero line */}
        <line
          x1={padX}
          y1={zeroY}
          x2={w - padX}
          y2={zeroY}
          stroke="#475569"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <text x={padX - 6} y={zeroY + 4} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
          $0
        </text>
        <text x={padX - 6} y={padY + 4} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
          {Math.round(yMax)}
        </text>
        <text x={padX - 6} y={h - padY + 4} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
          {Math.round(yMin)}
        </text>

        <path d={areaPath} fill={fillColor} />
        <path d={linePath} fill="none" stroke={lineColor} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

        {data.map((d, i) => (
          <g key={`${d.idx}_${i}`}>
            <circle
              cx={xOf(i)}
              cy={yOf(d.cumulative)}
              r={hoverIdx === i ? 5 : 2.8}
              fill={i === 0 ? '#94a3b8' : d.net >= 0 ? '#10b981' : '#f43f5e'}
              stroke="#121417"
              strokeWidth="1.5"
            />
            <circle
              cx={xOf(i)}
              cy={yOf(d.cumulative)}
              r={12}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function BankrollProfile() {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();
  const [sourceFilter, setSourceFilter] = useState('all');
  const [includeBots, setIncludeBots] = useState(true);
  const [tick, setTick] = useState(0);
  const [showAdd, setShowAdd] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [aliasInput, setAliasInput] = useState('');
  const [aliasSaved, setAliasSaved] = useState(false);

  const [form, setForm] = useState({
    title: '',
    source: 'live_cash',
    buyIn: '200',
    cashOut: '350',
    playedAt: new Date().toISOString().slice(0, 10),
    durationMins: '',
    notes: '',
  });

  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    const u1 = subscribeBankroll(bump);
    const u2 = subscribeCompletedSessions(bump);
    const u3 = subscribeBotsSessions(bump);
    const u4 = subscribeCustomBots(bump);
    return () => {
      u1(); u2(); u3(); u4();
    };
  }, []);

  const data = useMemo(
    () => buildUnifiedBankroll(sourceFilter, { includeBots }),
    [sourceFilter, includeBots, tick]
  );

  useEffect(() => {
    if (!aliasInput && data.aliases.length > 0) {
      setAliasInput(data.aliases.join(', '));
    }
  }, [data.aliases]);

  const counts = useMemo(
    () => ({
      completed: getCompletedSessions().length,
      bots: getBotsSessions().length,
      customBots: listCustomBots().length,
    }),
    [tick]
  );

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    const buyIn = Number(form.buyIn) || 0;
    const cashOut = Number(form.cashOut) || 0;
    const dateMs = form.playedAt ? new Date(`${form.playedAt}T18:00:00`).getTime() : Date.now();
    await saveBankrollEntry({
      title: form.title || getSourceMeta(form.source).label,
      source: form.source,
      buyIn,
      cashOut,
      net: Math.round((cashOut - buyIn) * 100) / 100,
      playedAt: Number.isFinite(dateMs) ? dateMs : Date.now(),
      durationMins: form.durationMins ? Number(form.durationMins) : undefined,
      notes: form.notes || undefined,
    });
    setForm({
      title: '',
      source: 'live_cash',
      buyIn: '200',
      cashOut: '',
      playedAt: new Date().toISOString().slice(0, 10),
      durationMins: '',
      notes: '',
    });
    setShowAdd(false);
  };

  const handleSaveAliases = () => {
    setPlayerAliases(aliasInput);
    setAliasSaved(true);
    setTimeout(() => setAliasSaved(false), 1800);
  };

  const handleManualSync = async () => {
    setSyncing(true);
    await syncRemoteBankrollEntries();
    setSyncing(false);
  };

  const s = data.summary;
  const maxAbsSource = Math.max(1, ...data.breakdown.map((b) => Math.abs(b.net)));

  return (
    <div className="min-h-screen bg-[#121417] text-white p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a2f37] pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="p-2 rounded-xl bg-[#1a1d22] hover:bg-slate-800 border border-[#2a2f37] text-slate-300 cursor-pointer"
              title="Back to home"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
                <Wallet size={21} className="text-emerald-400" /> Bankroll &amp; Profile
              </h1>
              <p className="text-xs text-slate-400">
                Unified profit curve, ROI, and cross-device sync across Live Games, Club MTTs, Leagues &amp; Bots.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <button
                type="button"
                onClick={handleManualSync}
                disabled={syncing}
                className="px-3 py-1.5 rounded-xl bg-[#1a1d22] hover:bg-slate-800 border border-[#2a2f37] text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} /> Sync
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow"
            >
              <Plus size={14} /> Log Session
            </button>
          </div>
        </div>

        {/* Account & Cross-Device Sync Card */}
        <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
              isAuthenticated
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}>
              <User size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-white">
                  {isAuthenticated ? (user?.full_name || user?.email || 'Signed In') : 'Local Offline Profile'}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase inline-flex items-center gap-1 ${
                  isAuthenticated
                    ? 'bg-emerald-950 border border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-950/60 border border-amber-500/40 text-amber-200'
                }`}>
                  {isAuthenticated ? <><Cloud size={10} /> Synced</> : <><CloudOff size={10} /> Device Only</>}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
                {counts.completed} live games · {counts.bots} bot games · {counts.customBots} custom bots · {data.allEntriesCount} ledger items
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-[#121417] border border-[#2a2f37] rounded-xl px-2.5 py-1">
              <input
                type="text"
                placeholder="My table name(s), e.g. Alex, Ace"
                value={aliasInput}
                onChange={(e) => setAliasInput(e.target.value)}
                className="bg-transparent text-xs text-white focus:outline-none w-48"
              />
              <button
                type="button"
                onClick={handleSaveAliases}
                className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer inline-flex items-center gap-1"
              >
                {aliasSaved ? <><Check size={11} /> Saved</> : 'Match'}
              </button>
            </div>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => logout()}
                className="px-3 py-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/50 text-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut size={13} /> Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => db.auth.redirectToLogin(window.location.href)}
                className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn size={13} /> Sign in to Sync
              </button>
            )}
          </div>
        </div>

        {/* Add manual session form */}
        {showAdd && (
          <form
            onSubmit={handleSaveEntry}
            className="rounded-xl border border-emerald-500/40 bg-[#161c1a] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <div className="sm:col-span-2">
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Session Title</label>
              <input
                type="text"
                required
                maxLength={80}
                placeholder="Friday $1/$2 Home Game"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="w-full rounded-lg bg-[#121417] border border-[#2a2f37] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Source</label>
              <select
                value={form.source}
                onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                className="w-full rounded-lg bg-[#121417] border border-[#2a2f37] px-3 py-2 text-xs text-white"
              >
                {BANKROLL_SOURCES.filter((x) => x.id !== 'all').map((src) => (
                  <option key={src.id} value={src.id}>{src.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Buy-In ($)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.buyIn}
                onChange={(e) => setForm((f) => ({ ...f, buyIn: e.target.value }))}
                className="w-full rounded-lg bg-[#121417] border border-[#2a2f37] px-3 py-2 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Cash-Out / Prize ($)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.cashOut}
                onChange={(e) => setForm((f) => ({ ...f, cashOut: e.target.value }))}
                className="w-full rounded-lg bg-[#121417] border border-[#2a2f37] px-3 py-2 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Date</label>
              <input
                type="date"
                value={form.playedAt}
                onChange={(e) => setForm((f) => ({ ...f, playedAt: e.target.value }))}
                className="w-full rounded-lg bg-[#121417] border border-[#2a2f37] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="sm:col-span-3 flex items-center justify-between gap-3">
              <input
                type="text"
                maxLength={300}
                placeholder="Optional note (e.g., table read, spot review)"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                className="flex-1 rounded-lg bg-[#121417] border border-[#2a2f37] px-3 py-2 text-xs text-white"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-3 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  Save Entry
                </button>
              </div>
            </div>
          </form>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-3.5">
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Net Profit</div>
            <div className={`text-xl font-black font-mono mt-1 flex items-center gap-1.5 ${
              s.totalNet >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}>
              {s.totalNet >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
              {fmtSigned(s.totalNet)}
            </div>
            <div className="text-[11px] text-slate-500 font-mono mt-0.5">
              In {fmtMoney(s.totalBuyIn)} · Out {fmtMoney(s.totalCashOut)}
            </div>
          </div>

          <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-3.5">
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">ROI</div>
            <div className={`text-xl font-black font-mono mt-1 ${
              s.roi >= 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}>
              {s.roi >= 0 ? '+' : ''}{s.roi}%
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Return on buy-ins</div>
          </div>

          <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-3.5">
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Win Rate</div>
            <div className="text-xl font-black font-mono mt-1 text-sky-300">{s.winRate}%</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{s.sessions} sessions tracked</div>
          </div>

          <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-3.5">
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Swing Range</div>
            <div className="text-sm font-bold font-mono mt-1.5 text-emerald-300">{fmtSigned(s.bestWin)}</div>
            <div className="text-xs font-mono text-rose-300">{fmtSigned(s.worstLoss)}</div>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {BANKROLL_SOURCES.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => setSourceFilter(src.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition-colors ${
                  sourceFilter === src.id
                    ? 'bg-[#2a2f37] border-emerald-500/60 text-white'
                    : 'bg-[#1a1d22] border-[#2a2f37] text-slate-400 hover:text-white'
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>
          <label className="text-xs text-slate-400 inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeBots}
              onChange={(e) => setIncludeBots(e.target.checked)}
              className="accent-emerald-500"
            />
            Include Bot Games
          </label>
        </div>

        {/* Equity Curve */}
        <div className="space-y-2">
          <h2 className="text-xs uppercase tracking-wider font-bold text-slate-400">
            Cumulative Profit Over Time
          </h2>
          <EquityCurve points={data.curve} />
        </div>

        {/* Source Breakdown + Recent Ledger */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 space-y-3">
            <h2 className="text-xs uppercase tracking-wider font-bold text-slate-400 flex items-center gap-1.5">
              <Layers size={13} className="text-sky-400" /> Profit by Source
            </h2>
            {data.breakdown.length === 0 ? (
              <p className="text-xs text-slate-500">Nothing logged yet.</p>
            ) : (
              data.breakdown.map((b) => {
                const meta = getSourceMeta(b.source);
                const pct = Math.max(6, Math.round((Math.abs(b.net) / maxAbsSource) * 100));
                return (
                  <div key={b.source} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">
                        {meta.label} <span className="text-slate-500 font-normal">({b.count})</span>
                      </span>
                      <span className={`font-mono font-bold ${b.net >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {fmtSigned(b.net)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#121417] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: b.net >= 0 ? '#10b981' : '#f43f5e',
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="lg:col-span-2 rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 space-y-3">
            <h2 className="text-xs uppercase tracking-wider font-bold text-slate-400 flex items-center gap-1.5">
              <Award size={13} className="text-amber-400" /> Session Ledger ({data.entries.length})
            </h2>
            {data.entries.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No sessions match this filter yet.
              </div>
            ) : (
              <div className="divide-y divide-[#252a33] max-h-96 overflow-y-auto">
                {data.entries.map((entry) => {
                  const meta = getSourceMeta(entry.source);
                  return (
                    <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-white truncate">{entry.title}</span>
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[#121417] border border-[#2a2f37] text-slate-300">
                            {meta.label}
                          </span>
                          {entry.isAuto && (
                            <span className="text-[9px] uppercase font-bold text-sky-400">Auto</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5 flex flex-wrap gap-x-2">
                          <span>{new Date(entry.playedAt).toLocaleDateString()}</span>
                          {entry.buyIn > 0 && <span>In {fmtMoney(entry.buyIn)}</span>}
                          {entry.finishRank ? <span>#{entry.finishRank}{entry.fieldSize ? `/${entry.fieldSize}` : ''}</span> : null}
                          {entry.notes ? <span className="text-slate-400 font-sans">· {entry.notes}</span> : null}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`font-mono text-xs font-black tabular-nums ${
                          entry.net >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}>
                          {fmtSigned(entry.net)}
                        </span>
                        {!entry.isAuto && (
                          <button
                            type="button"
                            onClick={() => deleteBankrollEntry(entry.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                            title="Delete entry"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
