import React, { useCallback, useEffect, useState } from 'react';
import {
  Trophy,
  Crown,
  Medal,
  Flame,
  Swords,
  Shield,
  TrendingUp,
  Coins,
  Plus,
  Trash2,
  ArrowLeft,
  RefreshCw,
  Copy,
  Check,
  Calendar,
  Award,
  Users,
  Sparkles,
  Loader2,
  AlertTriangle,
} from 'lucide-react';

const SCORING_LABELS = {
  points_and_elo: 'Points + Elo',
  elo_only: 'Pure Elo',
  cash_profit: 'Cash Profit',
};

const TROPHY_META = {
  season_champion: { icon: Crown, color: 'text-amber-300 border-amber-500/40 bg-amber-950/30' },
  elo_king: { icon: TrendingUp, color: 'text-sky-300 border-sky-500/40 bg-sky-950/30' },
  final_table_shark: { icon: Medal, color: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/30' },
  iron_man: { icon: Shield, color: 'text-indigo-300 border-indigo-500/40 bg-indigo-950/30' },
  knockout_artist: { icon: Swords, color: 'text-rose-300 border-rose-500/40 bg-rose-950/30' },
  high_roller: { icon: Coins, color: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/30' },
  biggest_heater: { icon: Flame, color: 'text-orange-300 border-orange-500/40 bg-orange-950/30' },
};

function fmtSigned(n, suffix = '') {
  const num = Number(n) || 0;
  const rounded = Math.round(num * 100) / 100;
  return `${rounded > 0 ? '+' : ''}${rounded}${suffix}`;
}

function emptyManualRow(idx) {
  return { name: '', finishRank: idx + 1, netProfit: '', knockouts: '0' };
}

export default function ClubLeaguesPanel({ playerId, playerName, availableRooms = [] }) {
  const [leagues, setLeagues] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [activeLeague, setActiveLeague] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [subTab, setSubTab] = useState('standings'); // 'standings' | 'events' | 'trophies'
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Directory / Create League form
  const [showCreate, setShowCreate] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [createForm, setCreateForm] = useState({
    name: '',
    description: '',
    seasonTitle: 'Season 1',
    totalWeeks: 8,
    scoringMode: 'points_and_elo',
    startingElo: 1200,
    kFactor: 32,
  });
  const [creating, setCreating] = useState(false);

  // Record Event form
  const [recordMode, setRecordMode] = useState('room'); // 'room' | 'manual'
  const [selectedRoomCode, setSelectedRoomCode] = useState('');
  const [eventTitle, setEventTitle] = useState('');
  const [eventWeek, setEventWeek] = useState('');
  const [eventType, setEventType] = useState('tournament');
  const [manualRows, setManualRows] = useState([emptyManualRow(0), emptyManualRow(1), emptyManualRow(2)]);
  const [recording, setRecording] = useState(false);

  // New Season modal state
  const [showNewSeason, setShowNewSeason] = useState(false);
  const [newSeasonTitle, setNewSeasonTitle] = useState('');
  const [newSeasonWeeks, setNewSeasonWeeks] = useState(8);
  const [softResetElo, setSoftResetElo] = useState(true);
  const [startingSeason, setStartingSeason] = useState(false);

  const loadLeagues = useCallback(async () => {
    setLoadingList(true);
    setError('');
    try {
      const res = await fetch('/api/club/leagues');
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'Could not load leagues.');
      setLeagues(Array.isArray(json.leagues) ? json.leagues : []);
    } catch (e) {
      setError(e?.message || 'Failed to load leagues.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  const openLeague = useCallback(async (code) => {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return;
    setLoadingDetail(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/club/leagues/${encodeURIComponent(clean)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'League not found.');
      setActiveLeague(json.league);
      setSubTab('standings');
    } catch (e) {
      setError(e?.message || 'Could not open league.');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadLeagues();
  }, [loadLeagues]);

  useEffect(() => {
    if (!selectedRoomCode && availableRooms.length > 0) {
      setSelectedRoomCode(availableRooms[0].code);
    }
  }, [availableRooms, selectedRoomCode]);

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCreateLeague = async (e) => {
    e.preventDefault();
    if (!createForm.name.trim() || creating) return;
    setCreating(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/club/leagues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostId: playerId,
          hostName: playerName || 'Host',
          ...createForm,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'Could not create league.');
      setActiveLeague(json.league);
      setShowCreate(false);
      setCreateForm({
        name: '',
        description: '',
        seasonTitle: 'Season 1',
        totalWeeks: 8,
        scoringMode: 'points_and_elo',
        startingElo: 1200,
        kFactor: 32,
      });
      setNotice(`League "${json.league.name}" created! Share code ${json.league.code}.`);
      loadLeagues();
    } catch (err) {
      setError(err?.message || 'Failed to create league.');
    } finally {
      setCreating(false);
    }
  };

  const handleRecordFromRoom = async (e) => {
    e.preventDefault();
    if (!activeLeague || !selectedRoomCode || recording) return;
    setRecording(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/club/rooms/${encodeURIComponent(selectedRoomCode)}/record-league`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leagueCode: activeLeague.code,
          hostId: playerId,
          title: eventTitle.trim() || undefined,
          weekNumber: eventWeek ? Number(eventWeek) : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'Could not record table results.');
      setActiveLeague(json.league);
      setEventTitle('');
      setEventWeek('');
      setNotice(`Recorded "${json.event.title}" from table ${selectedRoomCode}. Elo ratings updated!`);
      loadLeagues();
    } catch (err) {
      setError(err?.message || 'Failed to record room results.');
    } finally {
      setRecording(false);
    }
  };

  const handleRecordManual = async (e) => {
    e.preventDefault();
    if (!activeLeague || recording) return;
    const validRows = manualRows
      .filter((r) => r.name.trim())
      .map((r, idx) => ({
        playerId: r.name.trim().toLowerCase(),
        name: r.name.trim(),
        finishRank: Number(r.finishRank) || idx + 1,
        netProfit: Number(r.netProfit) || 0,
        knockouts: Math.max(0, Number(r.knockouts) || 0),
      }));
    if (validRows.length < 2) {
      setError('Enter at least 2 player names to record a week.');
      return;
    }
    setRecording(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/club/leagues/${encodeURIComponent(activeLeague.code)}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostId: playerId,
          weekNumber: eventWeek ? Number(eventWeek) : undefined,
          title: eventTitle.trim() || undefined,
          mode: eventType,
          results: validRows,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'Could not record event.');
      setActiveLeague(json.league);
      setEventTitle('');
      setEventWeek('');
      setManualRows([emptyManualRow(0), emptyManualRow(1), emptyManualRow(2)]);
      setNotice(`Recorded "${json.event.title}"! Standings & Elo recalculated.`);
      loadLeagues();
    } catch (err) {
      setError(err?.message || 'Failed to record manual event.');
    } finally {
      setRecording(false);
    }
  };

  const handleDeleteEvent = async (eventId) => {
    if (!activeLeague) return;
    setError('');
    setNotice('');
    try {
      const res = await fetch(
        `/api/club/leagues/${encodeURIComponent(activeLeague.code)}/events/${encodeURIComponent(eventId)}?hostId=${encodeURIComponent(playerId)}`,
        { method: 'DELETE' }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'Could not remove event.');
      setActiveLeague(json.league);
      setNotice('Event removed and all Elo ratings recalculated chronologically.');
      loadLeagues();
    } catch (err) {
      setError(err?.message || 'Failed to delete event.');
    }
  };

  const handleStartNewSeason = async (e) => {
    e.preventDefault();
    if (!activeLeague || startingSeason) return;
    setStartingSeason(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/club/leagues/${encodeURIComponent(activeLeague.code)}/new-season`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostId: playerId,
          nextSeasonTitle: newSeasonTitle.trim() || undefined,
          softResetElo,
          totalWeeks: Number(newSeasonWeeks) || activeLeague.totalWeeks,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'Could not start new season.');
      setActiveLeague(json.league);
      setShowNewSeason(false);
      setNewSeasonTitle('');
      setNotice(`Previous season archived & trophies awarded! Welcome to ${json.league.seasonTitle}.`);
      loadLeagues();
    } catch (err) {
      setError(err?.message || 'Failed to start new season.');
    } finally {
      setStartingSeason(false);
    }
  };

  const handleDeleteLeague = async () => {
    if (!activeLeague) return;
    if (!window.confirm(`Delete league "${activeLeague.name}" and all its seasons?`)) return;
    setError('');
    try {
      const res = await fetch(
        `/api/club/leagues/${encodeURIComponent(activeLeague.code)}?hostId=${encodeURIComponent(playerId)}`,
        { method: 'DELETE' }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'Could not delete league.');
      setActiveLeague(null);
      setNotice('League deleted.');
      loadLeagues();
    } catch (err) {
      setError(err?.message || 'Failed to delete league.');
    }
  };

  const isHost = activeLeague && activeLeague.hostId === playerId;

  // -------------------------------------------------------------------------
  // Detail View
  // -------------------------------------------------------------------------
  if (activeLeague) {
    const standings = activeLeague.standings || [];
    const events = [...(activeLeague.events || [])].reverse();
    const seasonTrophies = activeLeague.seasonTrophies || [];
    const pastSeasons = activeLeague.pastSeasons || [];
    const eventDeltas = activeLeague.eventDeltas || {};

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#2a2f37]">
          <div className="space-y-1 min-w-0">
            <button
              type="button"
              onClick={() => {
                setActiveLeague(null);
                setError('');
                setNotice('');
              }}
              className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer mb-1"
            >
              <ArrowLeft size={13} /> All Leagues
            </button>
            <div className="flex items-center gap-2 flex-wrap">
              <Trophy size={18} className="text-amber-400 shrink-0" />
              <h3 className="text-base sm:text-lg font-bold text-white truncate">{activeLeague.name}</h3>
              <button
                type="button"
                onClick={() => handleCopyCode(activeLeague.code)}
                className="px-2 py-0.5 rounded bg-[#121417] border border-[#2a2f37] text-[11px] font-mono font-bold text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                title="Copy league code"
              >
                {activeLeague.code}
                {copiedCode ? <Check size={11} /> : <Copy size={11} />}
              </button>
              <span className="px-2 py-0.5 rounded bg-amber-950/50 border border-amber-600/40 text-[10px] font-bold uppercase text-amber-300">
                {activeLeague.seasonTitle}
              </span>
            </div>
            <div className="text-xs text-slate-400 flex items-center gap-3 flex-wrap">
              <span>{SCORING_LABELS[activeLeague.scoringMode] || 'Points + Elo'}</span>
              <span>Week {Math.min(activeLeague.events.length, activeLeague.totalWeeks)}/{activeLeague.totalWeeks}</span>
              <span>Start Elo {activeLeague.startingElo} · K={activeLeague.kFactor}</span>
              <span>Host: {activeLeague.hostName}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openLeague(activeLeague.code)}
              className="p-2 rounded-lg bg-[#121417] hover:bg-[#232934] border border-[#2a2f37] text-slate-300 cursor-pointer"
              title="Refresh standings"
            >
              <RefreshCw size={14} className={loadingDetail ? 'animate-spin' : ''} />
            </button>
            {isHost && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setNewSeasonTitle(`Season ${activeLeague.currentSeasonNumber + 1}`);
                    setNewSeasonWeeks(activeLeague.totalWeeks);
                    setShowNewSeason(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Sparkles size={13} /> New Season
                </button>
                <button
                  type="button"
                  onClick={handleDeleteLeague}
                  className="p-2 rounded-lg bg-rose-950/50 hover:bg-rose-900/70 border border-rose-700/40 text-rose-300 cursor-pointer"
                  title="Delete league"
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle size={14} className="text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        {/* League Sub-tabs */}
        <div className="inline-flex rounded-xl bg-[#121417] p-1 border border-[#2a2f37] gap-1">
          {[
            { id: 'standings', label: `Standings & Elo (${standings.length})` },
            { id: 'events', label: `Weeks & Results (${activeLeague.events.length})` },
            { id: 'trophies', label: `Trophies & Archive (${seasonTrophies.length + (activeLeague.trophies?.length || 0)})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                subTab === tab.id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* New Season Modal */}
        {showNewSeason && isHost && (
          <form
            onSubmit={handleStartNewSeason}
            className="rounded-2xl border border-amber-500/40 bg-[#121417] p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-white flex items-center gap-1.5">
                <Crown size={15} className="text-amber-400" />
                Close {activeLeague.seasonTitle} &amp; Start Next Season
              </div>
              <button
                type="button"
                onClick={() => setShowNewSeason(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Current standings will be archived and all seasonal trophies will be permanently awarded to the Trophy Cabinet.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">Next Season Title</label>
                <input
                  type="text"
                  value={newSeasonTitle}
                  onChange={(e) => setNewSeasonTitle(e.target.value)}
                  className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">Total Weeks</label>
                <input
                  type="number"
                  min={1}
                  max={52}
                  value={newSeasonWeeks}
                  onChange={(e) => setNewSeasonWeeks(Number(e.target.value) || 8)}
                  className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={softResetElo}
                onChange={(e) => setSoftResetElo(e.target.checked)}
                className="accent-amber-500"
              />
              Soft-reset Elo (75% current + 25% {activeLeague.startingElo} baseline)
            </label>
            <button
              type="submit"
              disabled={startingSeason}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-bold cursor-pointer"
            >
              {startingSeason ? 'Archiving...' : 'Award Trophies & Start Season'}
            </button>
          </form>
        )}

        {/* TAB 1: STANDINGS & ELO */}
        {subTab === 'standings' && (
          <div className="rounded-xl border border-[#2a2f37] bg-[#121417] overflow-hidden">
            {standings.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Users size={26} className="mx-auto text-slate-500" />
                <div className="text-sm font-semibold text-slate-300">No players ranked yet</div>
                <p className="text-xs text-slate-500">
                  {isHost
                    ? 'Open the Weeks & Results tab to pull results from a Club Table or enter Week 1 manually.'
                    : 'Waiting for the league host to record Week 1 results.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#181c23] border-b border-[#2a2f37] text-[10px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-2.5 px-3 text-left">#</th>
                      <th className="py-2.5 px-2 text-left">Player</th>
                      <th className="py-2.5 px-2 text-right">Elo</th>
                      <th className="py-2.5 px-2 text-right">Peak</th>
                      <th className="py-2.5 px-2 text-right">Pts</th>
                      <th className="py-2.5 px-2 text-right">Wks</th>
                      <th className="py-2.5 px-2 text-right">W / Pod</th>
                      <th className="py-2.5 px-2 text-right">KO</th>
                      <th className="py-2.5 px-3 text-right">Net</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232830]">
                    {standings.map((row) => (
                      <tr key={row.playerId} className="hover:bg-[#1a1f27] transition-colors">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-300">
                          {row.rank === 1 ? (
                            <Crown size={14} className="text-amber-400 inline" />
                          ) : (
                            row.rank
                          )}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-white">{row.name}</span>
                            {row.trophies?.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-300" title={`${row.trophies.length} career trophies`}>
                                <Trophy size={11} /> {row.trophies.length}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono whitespace-nowrap">
                          <span className="font-bold text-white">{row.elo}</span>
                          {row.lastDelta !== 0 && (
                            <span
                              className={`ml-1 text-[10px] font-bold ${
                                row.lastDelta > 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {fmtSigned(row.lastDelta)}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-slate-400">{row.peakElo}</td>
                        <td className="py-2.5 px-2 text-right font-mono font-bold text-amber-300">{row.points}</td>
                        <td className="py-2.5 px-2 text-right font-mono text-slate-300">{row.eventsPlayed}</td>
                        <td className="py-2.5 px-2 text-right font-mono text-slate-300">
                          {row.wins}/{row.podiums}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-slate-300">{row.knockouts}</td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-bold ${
                            row.netProfit > 0
                              ? 'text-emerald-400'
                              : row.netProfit < 0
                              ? 'text-rose-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {fmtSigned(row.netProfit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: EVENTS & RECORD */}
        {subTab === 'events' && (
          <div className="space-y-4">
            {isHost && (
              <div className="rounded-xl border border-[#2a2f37] bg-[#121417] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Record Weekly Event
                  </div>
                  <div className="inline-flex rounded-lg bg-[#1a1d22] p-0.5 border border-[#2a2f37] gap-1">
                    <button
                      type="button"
                      onClick={() => setRecordMode('room')}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        recordMode === 'room' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      From Club Table
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecordMode('manual')}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        recordMode === 'manual' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Manual Entry
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    placeholder="Week Title (optional)"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    className="sm:col-span-2 rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-xs text-white placeholder:text-slate-500"
                  />
                  <input
                    type="number"
                    min={1}
                    max={52}
                    placeholder={`Week # (${(activeLeague.events.length || 0) + 1})`}
                    value={eventWeek}
                    onChange={(e) => setEventWeek(e.target.value)}
                    className="rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-xs text-white placeholder:text-slate-500"
                  />
                </div>

                {recordMode === 'room' ? (
                  <form onSubmit={handleRecordFromRoom} className="space-y-2.5">
                    {availableRooms.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No active Club Tables found right now. Create/finish a table or switch to <strong>Manual Entry</strong>.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={selectedRoomCode}
                          onChange={(e) => setSelectedRoomCode(e.target.value)}
                          className="flex-1 min-w-[200px] rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-xs text-white"
                        >
                          {availableRooms.map((r) => (
                            <option key={r.code} value={r.code}>
                              {r.name} ({r.code}) · {r.mode === 'tournament' ? 'Tournament' : 'Cash'} · {r.seatedCount} seated
                            </option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          disabled={recording || !selectedRoomCode}
                          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                        >
                          {recording ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                          Import &amp; Update Elo
                        </button>
                      </div>
                    )}
                  </form>
                ) : (
                  <form onSubmit={handleRecordManual} className="space-y-2.5">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-400">Format:</span>
                      <select
                        value={eventType}
                        onChange={(e) => setEventType(e.target.value)}
                        className="rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1 text-xs text-white"
                      >
                        <option value="tournament">Tournament (Rank)</option>
                        <option value="cash">Cash Game (Net Profit)</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      {manualRows.map((row, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                          <input
                            type="text"
                            placeholder={`Player ${idx + 1} name`}
                            value={row.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              setManualRows((prev) => prev.map((r, i) => (i === idx ? { ...r, name: val } : r)));
                            }}
                            className="col-span-5 rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
                          />
                          <input
                            type="number"
                            min={1}
                            placeholder="Rank"
                            value={row.finishRank}
                            onChange={(e) => {
                              const val = e.target.value;
                              setManualRows((prev) => prev.map((r, i) => (i === idx ? { ...r, finishRank: val } : r)));
                            }}
                            className="col-span-2 rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2 py-1.5 text-xs text-white font-mono"
                            title="Finish rank"
                          />
                          <input
                            type="number"
                            step="any"
                            placeholder="Net +/-"
                            value={row.netProfit}
                            onChange={(e) => {
                              const val = e.target.value;
                              setManualRows((prev) => prev.map((r, i) => (i === idx ? { ...r, netProfit: val } : r)));
                            }}
                            className="col-span-2 rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2 py-1.5 text-xs text-white font-mono"
                            title="Net profit"
                          />
                          <input
                            type="number"
                            min={0}
                            placeholder="KO"
                            value={row.knockouts}
                            onChange={(e) => {
                              const val = e.target.value;
                              setManualRows((prev) => prev.map((r, i) => (i === idx ? { ...r, knockouts: val } : r)));
                            }}
                            className="col-span-2 rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2 py-1.5 text-xs text-white font-mono"
                            title="Knockouts"
                          />
                          <button
                            type="button"
                            onClick={() => setManualRows((prev) => prev.length > 2 ? prev.filter((_, i) => i !== idx) : prev)}
                            className="col-span-1 text-slate-500 hover:text-rose-400 flex justify-center cursor-pointer"
                            title="Remove row"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => setManualRows((prev) => [...prev, emptyManualRow(prev.length)])}
                        className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                      >
                        + Add Player
                      </button>
                      <button
                        type="submit"
                        disabled={recording}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                      >
                        {recording ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                        Record Event
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Event History */}
            {events.length === 0 ? (
              <div className="rounded-xl border border-[#2a2f37] bg-[#121417] p-6 text-center text-xs text-slate-500">
                No weekly events recorded yet in {activeLeague.seasonTitle}.
              </div>
            ) : (
              <div className="space-y-3">
                {events.map((ev) => {
                  const deltas = eventDeltas[ev.id] || [];
                  return (
                    <div key={ev.id} className="rounded-xl border border-[#2a2f37] bg-[#121417] p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[11px] font-bold text-emerald-300">
                              Week {ev.weekNumber}
                            </span>
                            <span className="text-xs font-bold text-white">{ev.title}</span>
                            <span className="text-[10px] uppercase text-slate-400">
                              {ev.mode}
                              {ev.sourceRoomCode ? ` · Table ${ev.sourceRoomCode}` : ''}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Calendar size={11} /> {new Date(ev.playedAt).toLocaleDateString()} · {deltas.length} players
                          </div>
                        </div>
                        {isHost && (
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(ev.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 cursor-pointer"
                            title="Delete event & recalculate Elo"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {deltas.map((d) => (
                          <div
                            key={d.playerId}
                            className="rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 flex items-center justify-between text-xs gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-bold text-slate-400 w-5 shrink-0">#{d.finishRank}</span>
                              <span className="font-semibold text-white truncate">{d.name}</span>
                            </div>
                            <div className="font-mono text-[11px] whitespace-nowrap shrink-0 flex items-center gap-2">
                              <span className="text-amber-300">+{d.pointsAwarded}p</span>
                              <span className="text-slate-400">
                                {d.beforeElo}→<strong className="text-white">{d.afterElo}</strong>
                              </span>
                              <span className={`font-bold ${d.deltaElo >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                ({fmtSigned(d.deltaElo)})
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: TROPHIES & PAST SEASONS */}
        {subTab === 'trophies' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Award size={14} /> Current Season Leaders ({activeLeague.seasonTitle})
              </div>
              {seasonTrophies.length === 0 ? (
                <div className="rounded-xl border border-[#2a2f37] bg-[#121417] p-5 text-xs text-slate-500 text-center">
                  Record at least one weekly event to unlock live seasonal trophy races.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {seasonTrophies.map((t) => {
                    const meta = TROPHY_META[t.kind] || TROPHY_META.season_champion;
                    const Icon = meta.icon;
                    return (
                      <div
                        key={t.id}
                        className={`rounded-xl border p-3 flex items-center gap-3 ${meta.color}`}
                      >
                        <div className="p-2 rounded-lg bg-black/25 shrink-0">
                          <Icon size={18} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider opacity-85">{t.label}</div>
                          <div className="text-sm font-bold text-white truncate">{t.playerName}</div>
                          <div className="text-[11px] font-mono opacity-85">{t.metric}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {pastSeasons.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-[#2a2f37]">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Past Seasons Archive ({pastSeasons.length})
                </div>
                {pastSeasons.map((ps) => (
                  <div key={ps.seasonNumber} className="rounded-xl border border-[#2a2f37] bg-[#121417] p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Crown size={15} className="text-amber-400" />
                        <span className="text-sm font-bold text-white">{ps.title}</span>
                        <span className="text-xs text-amber-300 font-semibold">Champion: {ps.championName}</span>
                      </div>
                      <span className="text-[11px] text-slate-500">
                        {ps.totalEvents} weeks · Ended {new Date(ps.endedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(ps.trophies || []).map((tr) => (
                        <span
                          key={tr.id}
                          className="text-[10px] px-2 py-0.5 rounded bg-[#1a1d22] border border-[#2a2f37] text-slate-200"
                        >
                          <strong className="text-amber-300">{tr.label}:</strong> {tr.playerName} ({tr.metric})
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Directory / Create League View
  // -------------------------------------------------------------------------
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Trophy size={16} className="text-amber-400" />
            Multi-Week Club Leagues &amp; Elo
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Track seasonal standings, multiplayer Elo ratings, weekly games, and trophy winners.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
        >
          <Plus size={14} /> {showCreate ? 'Cancel' : 'Create League'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle size={14} className="text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreateLeague} className="rounded-xl border border-emerald-500/35 bg-[#121417] p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">League Name</label>
              <input
                type="text"
                required
                maxLength={60}
                value={createForm.name}
                onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Friday Night Home League"
                className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Season Title</label>
              <input
                type="text"
                maxLength={48}
                value={createForm.seasonTitle}
                onChange={(e) => setCreateForm((f) => ({ ...f, seasonTitle: e.target.value }))}
                placeholder="Season 1"
                className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Scoring</label>
              <select
                value={createForm.scoringMode}
                onChange={(e) => setCreateForm((f) => ({ ...f, scoringMode: e.target.value }))}
                className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-2 text-xs text-white"
              >
                <option value="points_and_elo">Points + Elo</option>
                <option value="elo_only">Pure Elo</option>
                <option value="cash_profit">Cash Profit</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Weeks</label>
              <input
                type="number"
                min={1}
                max={52}
                value={createForm.totalWeeks}
                onChange={(e) => setCreateForm((f) => ({ ...f, totalWeeks: Number(e.target.value) || 8 }))}
                className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-2 text-xs text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Start Elo</label>
              <input
                type="number"
                min={800}
                max={2000}
                value={createForm.startingElo}
                onChange={(e) => setCreateForm((f) => ({ ...f, startingElo: Number(e.target.value) || 1200 }))}
                className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-2 text-xs text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">K-Factor</label>
              <input
                type="number"
                min={12}
                max={64}
                value={createForm.kFactor}
                onChange={(e) => setCreateForm((f) => ({ ...f, kFactor: Number(e.target.value) || 32 }))}
                className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-2 text-xs text-white font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={creating || !createForm.name.trim()}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
          >
            {creating ? 'Creating League...' : 'Launch Club League'}
          </button>
        </form>
      )}

      {/* Open by Code */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          openLeague(joinCode);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          maxLength={8}
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          placeholder="Open league by code (e.g. LG4K92)"
          className="flex-1 rounded-xl bg-[#121417] border border-[#2a2f37] px-3.5 py-2 text-xs font-mono font-bold uppercase text-white placeholder:text-slate-500 placeholder:font-sans placeholder:font-normal focus:outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          disabled={!joinCode.trim()}
          className="px-4 py-2 rounded-xl bg-[#2a2f37] hover:bg-slate-600 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
        >
          Open
        </button>
      </form>

      {/* Existing Leagues List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300">Club Leagues ({leagues.length})</span>
          <button
            type="button"
            onClick={loadLeagues}
            className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw size={12} className={loadingList ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>

        {leagues.length === 0 ? (
          <div className="rounded-xl border border-[#2a2f37] bg-[#121417] p-6 text-center space-y-1.5">
            <Trophy size={24} className="mx-auto text-slate-500" />
            <div className="text-xs font-semibold text-slate-300">No club leagues yet</div>
            <p className="text-[11px] text-slate-500">
              Create your first multi-week league to track Elo ratings, weekly standings, and season trophies.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {leagues.map((lg) => (
              <button
                key={lg.code}
                type="button"
                onClick={() => openLeague(lg.code)}
                className="w-full text-left rounded-xl bg-[#121417] hover:bg-[#191e26] border border-[#2a2f37] hover:border-amber-500/50 px-3.5 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-bold text-white flex-wrap">
                    <Trophy size={13} className="text-amber-400 shrink-0" />
                    <span className="truncate">{lg.name}</span>
                    <span className="font-mono text-emerald-300">{lg.code}</span>
                    <span className="text-[10px] font-semibold text-amber-300">{lg.seasonTitle}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {SCORING_LABELS[lg.scoringMode] || 'Points + Elo'} · Week {lg.eventsPlayed}/{lg.totalWeeks} ·{' '}
                    {lg.playerCount} players
                    {lg.leaderName ? ` · Leader: ${lg.leaderName} (${lg.leaderElo} Elo)` : ''}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-amber-600/20 border border-amber-500/40 text-amber-200 text-xs font-semibold shrink-0">
                  Standings
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
