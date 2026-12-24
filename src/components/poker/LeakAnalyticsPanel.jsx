import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Play,
  Target,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Sparkles,
} from 'lucide-react';
import {
  collectSavedHandsFromStores,
  extractDistinctPlayerNames,
  analyzePlayerLeaks,
} from '@/lib/handAnalytics';
import HandReplayerModal from '@/components/poker/HandReplayerModal';
import AiCoachPanel from '@/components/poker/AiCoachPanel';

const SEVERITY_STYLES = {
  critical: {
    label: 'High Priority Leak',
    text: 'text-rose-400',
    border: 'border-rose-500/35',
    bg: 'bg-rose-950/20',
  },
  moderate: {
    label: 'Leak to Plug',
    text: 'text-amber-300',
    border: 'border-amber-500/35',
    bg: 'bg-amber-950/20',
  },
  watch: {
    label: 'Watch Spot',
    text: 'text-sky-300',
    border: 'border-sky-500/35',
    bg: 'bg-sky-950/20',
  },
  solid: {
    label: 'Solid Baseline',
    text: 'text-emerald-300',
    border: 'border-emerald-500/35',
    bg: 'bg-emerald-950/20',
  },
};

function fmtStatPct(val) {
  return val == null || !Number.isFinite(val) ? '—' : `${val}%`;
}

function fmtSigned(val, suffix = '') {
  if (val == null || !Number.isFinite(val)) return '—';
  const r = Math.round(val * 10) / 10;
  return `${r >= 0 ? '+' : ''}${r}${suffix}`;
}

export default function LeakAnalyticsPanel({
  clubHands = null,
  defaultHeroName = '',
  title = 'Automated Leak Finder & Analytics',
  initialTab = 'leaks',
  scopeOnly = false,
}) {
  const navigate = useNavigate();
  const buckets = useMemo(() => collectSavedHandsFromStores(clubHands || []), [clubHands]);

  const availableSources = useMemo(() => {
    const items = [];
    if (clubHands && clubHands.length > 0) {
      items.push({
        id: 'club',
        label: scopeOnly ? `This Game (${clubHands.length})` : `Club Table (${clubHands.length})`,
      });
    }
    if (!scopeOnly || !(clubHands && clubHands.length > 0)) {
      items.push({ id: 'all', label: `All Saved (${buckets.all.length})` });
      if (buckets.histories.length) items.push({ id: 'histories', label: `Histories (${buckets.histories.length})` });
      if (buckets.completed.length) items.push({ id: 'completed', label: `Complete Games (${buckets.completed.length})` });
      if (buckets.bots.length) items.push({ id: 'bots', label: `Bot Games (${buckets.bots.length})` });
    }
    return items;
  }, [buckets, clubHands, scopeOnly]);

  const [sourceId, setSourceId] = useState(() => (clubHands?.length ? 'club' : 'all'));
  const [activeTab, setActiveTab] = useState(initialTab === 'coach' ? 'coach' : 'leaks');
  useEffect(() => {
    setActiveTab(initialTab === 'coach' ? 'coach' : 'leaks');
  }, [initialTab]);
  const activeHands = useMemo(() => buckets[sourceId] || buckets.all, [buckets, sourceId]);

  const playerOptions = useMemo(() => extractDistinctPlayerNames(activeHands), [activeHands]);
  const [heroName, setHeroName] = useState(() => defaultHeroName || 'You');

  useEffect(() => {
    if (!playerOptions.length) return;
    if (defaultHeroName && playerOptions.some((p) => p.name === defaultHeroName)) {
      setHeroName(defaultHeroName);
      return;
    }
    if (!playerOptions.some((p) => p.name === heroName)) {
      setHeroName(playerOptions[0].name);
    }
  }, [playerOptions, defaultHeroName, heroName]);

  const [tableSizeFilter, setTableSizeFilter] = useState('all');
  const [variantFilter, setVariantFilter] = useState('all');

  const report = useMemo(
    () => analyzePlayerLeaks(activeHands, heroName, { tableSizeFilter, variantFilter }),
    [activeHands, heroName, tableSizeFilter, variantFilter]
  );

  // Reset tableSizeFilter / variantFilter cleanly if switching source/hero removes them
  useEffect(() => {
    if (tableSizeFilter !== 'all' && !(report.tableSizeInfo?.counts?.[tableSizeFilter] > 0)) {
      setTableSizeFilter('all');
    }
  }, [sourceId, heroName, tableSizeFilter, report.tableSizeInfo?.counts]);

  useEffect(() => {
    if (variantFilter !== 'all' && !(report.variantInfo?.counts?.[variantFilter] > 0)) {
      setVariantFilter('all');
    }
  }, [sourceId, heroName, variantFilter, report.variantInfo?.counts]);

  const [replayContext, setReplayContext] = useState(null); // { hands, initialIndex }

  const st = report.stats;
  const tsi = report.tableSizeInfo;
  const vi = report.variantInfo;

  return (
    <div className="space-y-5 text-slate-100">
      {/* Header & Controls */}
      <div className="rounded-2xl border border-slate-800 bg-[#12161f] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <Activity size={18} className="text-emerald-400" />
            {title}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {vi?.isIndianPoker
              ? 'Single-street entry rates, bet/raise pressure, showdown reads, and penalty discipline for Indian Poker.'
              : vi?.isBombPot
              ? 'Multiway postflop aggression, showdown discipline, and equity realization tailored for Bomb Pots.'
              : vi?.isAoF
              ? 'Push/Fold shove rates, seat winrates, and short-stack diagnostics for All-In or Fold.'
              : 'Variant-aware frequencies, positional BB/100, and GTO benchmark leak checks across your saved hands.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-[#0b0e14] p-1 rounded-xl border border-slate-800">
            {availableSources.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => setSourceId(src.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  sourceId === src.id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>

          {playerOptions.length > 0 && (
            <select
              value={heroName}
              onChange={(e) => setHeroName(e.target.value)}
              className="rounded-xl bg-[#0b0e14] border border-slate-700 px-3 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
            >
              {playerOptions.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({p.handCount} hands)
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Sub-view Switcher: Leak Finder vs AI GTO Coach + Table Size Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[#0b0e14] p-1 border border-slate-800 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('leaks')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'leaks' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Activity size={14} /> Leak Finder
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('coach')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'coach' ? 'bg-amber-500 text-black shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles size={14} /> GTO Coach
          </button>
        </div>

        {tsi && tsi.breakdown.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 bg-[#0b0e14] p-1 rounded-xl border border-slate-800">
            {tsi.breakdown.length > 1 && (
              <button
                type="button"
                onClick={() => setTableSizeFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                  tableSizeFilter === 'all' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                All Sizes ({tsi.allMatchingCount})
              </button>
            )}
            {tsi.breakdown.map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTableSizeFilter(tb.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                  tableSizeFilter === tb.id || tsi.breakdown.length === 1
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tb.shortLabel} ({tb.hands})
              </button>
            ))}
          </div>
        )}
      </div>

      {vi && vi.breakdown.length > 1 && (
        <div className="flex flex-wrap items-center gap-1 bg-[#0b0e14] p-1 rounded-xl border border-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setVariantFilter('all')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
              variantFilter === 'all' ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'
            }`}
          >
            All Variants ({vi.allMatchingCount})
          </button>
          {vi.breakdown.map((vb) => (
            <button
              key={vb.id}
              type="button"
              onClick={() => setVariantFilter(vb.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                variantFilter === vb.id ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              {vb.label} ({vb.hands})
            </button>
          ))}
        </div>
      )}

      {tsi && report.handCount > 0 && (
        <div className="text-[11px] text-slate-400 px-1 flex flex-wrap items-center gap-2">
          {vi && (
            <span className="px-2 py-0.5 rounded-md bg-amber-950/50 border border-amber-500/35 text-amber-200 font-semibold">
              {vi.shortLabel}
            </span>
          )}
          <span className="px-2 py-0.5 rounded-md bg-sky-950/50 border border-sky-500/30 text-sky-200 font-semibold">
            {tsi.label}
          </span>
          <span>
            {vi?.isMixedFamilies
              ? 'Mixed variants detected — select a single variant pill above for exact variant benchmarks.'
              : `Benchmarks automatically adapt to ${vi?.shortLabel || "Hold'em"} rules and the exact number of players dealt in.`}
          </span>
        </div>
      )}

      {report.handCount === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#12161f] p-8 text-center space-y-2">
          <BarChart3 size={28} className="mx-auto text-slate-500" />
          <div className="text-sm font-semibold text-slate-300">No saved hands found for this filter yet</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Play hands in Action Tracker, Play Bots, or Private Club Tables and save games to unlock automated leak analysis, AI coaching, and street-by-street replay.
          </p>
        </div>
      ) : activeTab === 'coach' ? (
        <AiCoachPanel
          report={report}
          heroName={heroName}
          sessionTitle={title}
          onReplayHand={(handNumber) => {
            const idx = activeHands.findIndex((h) => Number(h.handNumber) === Number(handNumber));
            if (idx >= 0) {
              setReplayContext({ hands: activeHands, initialIndex: idx });
            }
          }}
        />
      ) : (
        <>
          {/* KPI Summary Strip (variant-aware) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {(vi?.isIndianPoker && st.ip
              ? [
                  { label: 'Sample Hands', val: report.handCount.toLocaleString('en-US'), sub: st.bbPer100 != null ? `Net ${fmtSigned(st.netBB, ' BB')}` : 'Single-street' },
                  {
                    label: st.bbPer100 != null ? 'Winrate' : 'Net Chips',
                    val: st.bbPer100 != null ? fmtSigned(st.bbPer100, ' BB/100') : `${st.netChips >= 0 ? '+' : ''}${st.netChips.toLocaleString('en-US')}`,
                    sub: `${st.netChips >= 0 ? '+' : ''}${st.netChips.toLocaleString('en-US')} chips`,
                    accent: (st.bbPer100 ?? st.netChips ?? 0) >= 0 ? 'text-emerald-300' : 'text-rose-400',
                  },
                  { label: 'Entry / Raise', val: `${fmtStatPct(st.ip.entryPct)} / ${fmtStatPct(st.ip.aggRaisePct)}`, sub: `Call-only ${fmtStatPct(st.ip.passiveCallPct)}` },
                  { label: 'Fold / Check', val: `${fmtStatPct(st.ip.foldPct)} / ${fmtStatPct(st.ip.checkPct)}`, sub: vi.foldPenaltyEnabled ? `Penalties: ${st.ip.penaltyEvents}` : 'No fold penalty' },
                  {
                    label: 'AF / AFq',
                    val: `${st.ip.af === Number.POSITIVE_INFINITY ? '∞' : st.ip.af ?? '—'} / ${fmtStatPct(st.ip.afq)}`,
                    sub: 'Single-street pressure',
                  },
                  {
                    label: 'WTSD / W$SD',
                    val: `${fmtStatPct(st.ip.wtsd)} / ${fmtStatPct(st.ip.wsd)}`,
                    sub: `${st.ip.counts.showdownCount} showdown${st.ip.counts.showdownCount === 1 ? '' : 's'}`,
                  },
                ]
              : vi?.isBombPot
              ? [
                  { label: 'Sample Hands', val: report.handCount.toLocaleString('en-US'), sub: `Net ${fmtSigned(st.netBB, ' BB')}` },
                  {
                    label: 'Winrate',
                    val: fmtSigned(st.bbPer100, ' BB/100'),
                    sub: `${st.netChips >= 0 ? '+' : ''}${st.netChips.toLocaleString('en-US')} chips`,
                    accent: (st.bbPer100 || 0) >= 0 ? 'text-emerald-300' : 'text-rose-400',
                  },
                  { label: 'Flop Action', val: 'No Preflop', sub: 'Mandatory ante' },
                  { label: 'Fold Flop Bet', val: fmtStatPct(st.foldToCbet), sub: `Turn Brl ${fmtStatPct(st.turnBarrel)}` },
                  { label: 'Postflop AF', val: `${st.af === Number.POSITIVE_INFINITY ? '∞' : st.af ?? '—'}`, sub: `AFq ${fmtStatPct(st.afq)}` },
                  { label: 'WTSD / W$SD', val: `${fmtStatPct(st.wtsd)} / ${fmtStatPct(st.wsd)}`, sub: `WWSF ${fmtStatPct(st.wwsf)}` },
                ]
              : vi?.isAoF
              ? [
                  { label: 'Sample Hands', val: report.handCount.toLocaleString('en-US'), sub: `Net ${fmtSigned(st.netBB, ' BB')}` },
                  {
                    label: 'Winrate',
                    val: fmtSigned(st.bbPer100, ' BB/100'),
                    sub: `${st.netChips >= 0 ? '+' : ''}${st.netChips.toLocaleString('en-US')} chips`,
                    accent: (st.bbPer100 || 0) >= 0 ? 'text-emerald-300' : 'text-rose-400',
                  },
                  { label: 'Shove %', val: fmtStatPct(st.vpip), sub: `RFI ${fmtStatPct(st.rfi)}` },
                  { label: 'Fold %', val: st.vpip != null ? fmtStatPct(Math.round((100 - st.vpip) * 10) / 10) : '—', sub: 'Push/Fold only' },
                  { label: 'WTSD / W$SD', val: `${fmtStatPct(st.wtsd)} / ${fmtStatPct(st.wsd)}`, sub: 'All-in runouts' },
                  { label: 'Format', val: vi.shortLabel, sub: tsi?.label || '' },
                ]
              : [
                  { label: 'Sample Hands', val: report.handCount.toLocaleString('en-US'), sub: `Net ${fmtSigned(st.netBB, ' BB')}` },
                  {
                    label: 'Winrate',
                    val: fmtSigned(st.bbPer100, ' BB/100'),
                    sub: `${st.netChips >= 0 ? '+' : ''}${st.netChips.toLocaleString('en-US')} chips`,
                    accent: (st.bbPer100 || 0) >= 0 ? 'text-emerald-300' : 'text-rose-400',
                  },
                  { label: 'VPIP / PFR', val: `${fmtStatPct(st.vpip)} / ${fmtStatPct(st.pfr)}`, sub: `Gap ${fmtStatPct(st.vpipPfrGap)}` },
                  { label: '3-Bet / Fold 3B', val: `${fmtStatPct(st.threeBet)} / ${fmtStatPct(st.foldToThreeBet)}`, sub: `RFI ${fmtStatPct(st.rfi)}` },
                  { label: 'C-Bet / Turn Brl', val: `${fmtStatPct(st.cbet)} / ${fmtStatPct(st.turnBarrel)}`, sub: `Fold CB ${fmtStatPct(st.foldToCbet)}` },
                  {
                    label: 'AF / W$SD',
                    val: `${st.af === Number.POSITIVE_INFINITY ? '∞' : st.af ?? '—'} / ${fmtStatPct(st.wsd)}`,
                    sub: `WTSD ${fmtStatPct(st.wtsd)} · WWSF ${fmtStatPct(st.wwsf)}`,
                  },
                ]
            ).map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-slate-800 bg-[#12161f] p-3">
                <div className="text-[11px] text-slate-400">{kpi.label}</div>
                <div className={`text-base font-bold font-mono tabular-nums mt-0.5 ${kpi.accent || 'text-white'}`}>
                  {kpi.val}
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">{kpi.sub}</div>
              </div>
            ))}
          </div>

          {report.handCount < 5 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 px-4 py-2.5 text-xs text-amber-200">
              Small sample ({report.handCount} hands). Log at least 15–30 hands for reliable leak confidence.
            </div>
          )}

          {/* Automated Leak Diagnostics */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Target size={15} className="text-amber-400" />
                Automated Leak Diagnostics
              </h3>
              <span className="text-[11px] text-slate-500 font-mono">
                {report.leaks.length} finding{report.leaks.length === 1 ? '' : 's'}
              </span>
            </div>

            {report.leaks.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-[#12161f] p-4 text-xs text-slate-400">
                Play a few more hands with showdown & postflop actions to generate automated leak diagnostics.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {report.leaks.map((lk) => {
                  const sty = SEVERITY_STYLES[lk.severity] || SEVERITY_STYLES.watch;
                  return (
                    <div
                      key={lk.id}
                      className={`rounded-2xl border ${sty.border} ${sty.bg} p-4 flex flex-col justify-between gap-3`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className={`font-bold flex items-center gap-1.5 ${sty.text}`}>
                            {lk.severity === 'solid' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                            {sty.label}
                          </span>
                          <span className="font-mono text-slate-400 tabular-nums">
                            {lk.metric}: <strong className="text-white">{lk.actual}</strong> · Target {lk.target} ({lk.sampleCount} opps)
                          </span>
                        </div>
                        <div className="text-sm font-bold text-white">{lk.headline}</div>
                        <p className="text-xs text-slate-300 leading-relaxed">{lk.explanation}</p>
                        <div className="text-xs text-emerald-300/90 font-medium">
                          Adjustment: {lk.recommendation}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
                        {lk.sampleHands?.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setReplayContext({ hands: lk.sampleHands, initialIndex: 0 })}
                            className="px-3 py-1.5 rounded-lg bg-[#0b0e14] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5"
                          >
                            <Play size={12} className="text-emerald-400" />
                            Replay Sample ({lk.sampleHands.length})
                          </button>
                        )}
                        {lk.trainerAction && (
                          <button
                            type="button"
                            onClick={() => navigate(lk.trainerAction.path)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-xs font-semibold text-emerald-200 cursor-pointer"
                          >
                            {lk.trainerAction.label}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Performance by Table Size (when game shifted between Full Ring / 6-Max / Short / HU) */}
          {tsi?.breakdown?.length > 1 && (
            <div className="rounded-2xl border border-slate-800 bg-[#12161f] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-bold text-white">Performance by Table Size</h3>
                <span className="text-[11px] text-slate-500">Click a row to filter leaks to that seat count</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-slate-500 border-b border-slate-800">
                    <tr>
                      <th className="text-left py-2">Table Size</th>
                      <th className="text-right py-2">Avg Players</th>
                      <th className="text-right py-2">Hands</th>
                      <th className="text-right py-2">VPIP</th>
                      <th className="text-right py-2">PFR</th>
                      <th className="text-right py-2">Net BB</th>
                      <th className="text-right py-2">BB/100</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                    {tsi.breakdown.map((tb) => {
                      const active = tableSizeFilter === tb.id;
                      return (
                        <tr
                          key={tb.id}
                          onClick={() => setTableSizeFilter(active ? 'all' : tb.id)}
                          className={`cursor-pointer transition-colors ${active ? 'bg-sky-950/35' : 'hover:bg-slate-800/40'}`}
                        >
                          <td className="py-2 font-sans font-bold text-white">{tb.label}</td>
                          <td className="py-2 text-right text-slate-400">{tb.avgPlayers}</td>
                          <td className="py-2 text-right text-slate-300">{tb.hands}</td>
                          <td className="py-2 text-right text-slate-300">{fmtStatPct(tb.vpipPct)}</td>
                          <td className="py-2 text-right text-slate-300">{fmtStatPct(tb.pfrPct)}</td>
                          <td className={`py-2 text-right font-bold ${tb.netBB >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {fmtSigned(tb.netBB)}
                          </td>
                          <td className={`py-2 text-right font-bold ${tb.bb100 >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {fmtSigned(tb.bb100)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Positional P&L Breakdown + Notable Hands */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#12161f] p-4">
              <h3 className="text-sm font-bold text-white mb-3">Performance by Position</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-slate-500 border-b border-slate-800">
                    <tr>
                      <th className="text-left py-2">Pos</th>
                      <th className="text-right py-2">Hands</th>
                      <th className="text-right py-2">{vi?.isIndianPoker ? 'Entry' : vi?.isAoF ? 'Shove' : 'VPIP'}</th>
                      <th className="text-right py-2">{vi?.isIndianPoker ? 'Raise' : 'PFR'}</th>
                      <th className="text-right py-2">Net BB</th>
                      <th className="text-right py-2">BB/100</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                    {report.positionalBreakdown.map((row) => (
                      <tr key={row.position}>
                        <td className="py-2 font-sans font-bold text-white">{row.position}</td>
                        <td className="py-2 text-right text-slate-300">{row.hands}</td>
                        <td className="py-2 text-right text-slate-300">{fmtStatPct(row.vpipPct)}</td>
                        <td className="py-2 text-right text-slate-300">{fmtStatPct(row.pfrPct)}</td>
                        <td className={`py-2 text-right font-bold ${row.netBB >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {fmtSigned(row.netBB)}
                        </td>
                        <td className={`py-2 text-right font-bold ${row.bb100 >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {fmtSigned(row.bb100)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#12161f] p-4 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5 mb-2">
                  <TrendingUp size={15} className="text-emerald-400" /> Biggest Wins
                </h3>
                {report.biggestWins.length === 0 ? (
                  <p className="text-xs text-slate-500">No winning pots recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {report.biggestWins.map((item, idx) => (
                      <button
                        key={`w_${idx}`}
                        type="button"
                        onClick={() =>
                          setReplayContext({
                            hands: report.biggestWins.map((x) => x.hand),
                            initialIndex: idx,
                          })
                        }
                        className="w-full rounded-xl bg-[#0b0e14] hover:bg-slate-800/80 border border-slate-800 px-3 py-2 flex items-center justify-between text-xs cursor-pointer transition-colors"
                      >
                        <span className="text-slate-200 truncate">
                          Hand #{item.handNumber} {item.sourceLabel ? `· ${item.sourceLabel}` : ''}
                        </span>
                        <span className="font-mono font-bold text-emerald-400 flex items-center gap-1.5 shrink-0 tabular-nums">
                          +{item.netBB} BB <Play size={11} />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-800">
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5 mb-2">
                  <TrendingDown size={15} className="text-rose-400" /> Biggest Losses
                </h3>
                {report.biggestLosses.length === 0 ? (
                  <p className="text-xs text-slate-500">No losing pots recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {report.biggestLosses.map((item, idx) => (
                      <button
                        key={`l_${idx}`}
                        type="button"
                        onClick={() =>
                          setReplayContext({
                            hands: report.biggestLosses.map((x) => x.hand),
                            initialIndex: idx,
                          })
                        }
                        className="w-full rounded-xl bg-[#0b0e14] hover:bg-slate-800/80 border border-slate-800 px-3 py-2 flex items-center justify-between text-xs cursor-pointer transition-colors"
                      >
                        <span className="text-slate-200 truncate">
                          Hand #{item.handNumber} {item.sourceLabel ? `· ${item.sourceLabel}` : ''}
                        </span>
                        <span className="font-mono font-bold text-rose-400 flex items-center gap-1.5 shrink-0 tabular-nums">
                          {item.netBB} BB <Play size={11} />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {replayContext && (
        <HandReplayerModal
          hands={replayContext.hands}
          initialIndex={replayContext.initialIndex}
          onClose={() => setReplayContext(null)}
        />
      )}
    </div>
  );
}
