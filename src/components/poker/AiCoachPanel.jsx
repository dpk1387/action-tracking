import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Play,
  Send,
  RefreshCw,
  Target,
  Brain,
  ClipboardList,
  MessageSquare,
  Cpu,
} from 'lucide-react';
import { generateLocalCoachReport, answerCoachQuestionLocally } from '@/lib/localGtoCoach';

const GRADE_STYLE = {
  'A+': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
  A: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
  'A-': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  'B+': 'bg-sky-500/20 text-sky-300 border-sky-500/50',
  B: 'bg-sky-500/20 text-sky-300 border-sky-500/50',
  'B-': 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  'C+': 'bg-amber-500/20 text-amber-300 border-amber-500/50',
  C: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
  'C-': 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  D: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
  F: 'bg-rose-500/25 text-rose-300 border-rose-500/60',
};

const VERDICT_STYLE = {
  strong: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  mixed: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  mistake: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  blunder: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
};

const SEVERITY_STYLE = {
  high: 'border-rose-500/40 bg-rose-950/20 text-rose-300',
  medium: 'border-amber-500/40 bg-amber-950/20 text-amber-300',
  low: 'border-sky-500/40 bg-sky-950/20 text-sky-300',
};

function fmtCard(c) {
  if (!c) return '';
  if (typeof c === 'string') return c;
  return `${c.rank || ''}${c.suit || ''}`;
}

function summarizeHandForCoach(item, heroName) {
  const h = item?.hand;
  if (!h) return null;
  const players = Array.isArray(h.players) ? h.players : [];
  const hero = players.find((p) => p?.name === heroName);
  const heroCards = (hero?.cards || hero?.holeCards || []).map(fmtCard).filter(Boolean);
  const board = (h.board || []).map(fmtCard).filter(Boolean);
  const actions = (h.actions || [])
    .slice(0, 28)
    .map((a) => {
      const amt = Number(a.amount) > 0 ? ` ${a.amount}` : '';
      return `${a.street || 'pre'}:${a.player} ${a.action || a.type}${amt}`;
    });
  return {
    handNumber: item.handNumber || h.handNumber || 0,
    variant: h.variant || 'nlh',
    blinds: `${h.smallBlind || 0}/${h.bigBlind || 0}`,
    heroPosition: hero?.position || (h.positions && h.positions[heroName]) || 'Unknown',
    heroCards,
    board,
    netBB: item.netBB,
    netChips: item.net,
    pot: h.pot || 0,
    actions,
  };
}

function readCache(cacheKey) {
  try {
    const raw = localStorage.getItem(cacheKey);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(cacheKey, data) {
  try {
    localStorage.setItem(cacheKey, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export default function AiCoachPanel({
  report,
  heroName,
  sessionTitle = 'Completed Game',
  onReplayHand,
}) {
  const vi = report?.variantInfo || null;
  const cacheKey = useMemo(() => {
    const safeTitle = String(sessionTitle || 'game').slice(0, 48).replace(/\W+/g, '_');
    const safeHero = String(heroName || 'You').slice(0, 24).replace(/\W+/g, '_');
    const safeVar = String(vi?.primaryVariant || 'nlh').replace(/\W+/g, '_');
    const safeMix = vi?.isMixed ? 'mix' : safeVar;
    return `poker_ai_coach_v2_${safeTitle}_${safeHero}_${safeMix}_${report?.handCount || 0}`;
  }, [sessionTitle, heroName, vi?.primaryVariant, vi?.isMixed, report?.handCount]);

  const [coachData, setCoachData] = useState(() => readCache(cacheKey));
  const [engineMode, setEngineMode] = useState('local'); // 'local' (free, built-in) | 'gemini'
  const [fallbackNotice, setFallbackNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [drillAnswers, setDrillAnswers] = useState({});

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState('');
  const [messages, setMessages] = useState([]);

  useEffect(() => {
    setCoachData(readCache(cacheKey));
    setError('');
    setFallbackNotice('');
    setDrillAnswers({});
    setMessages([]);
    setAskError('');
  }, [cacheKey]);

  const compactSummary = useMemo(() => {
    const st = report?.stats || {};
    return {
      variantInfo: vi
        ? {
            primaryVariant: vi.primaryVariant,
            family: vi.family,
            label: vi.label,
            shortLabel: vi.shortLabel,
            isMixed: vi.isMixed,
            isIndianPoker: vi.isIndianPoker,
            isNoBoard: vi.isNoBoard,
            isBombPot: vi.isBombPot,
            isShortDeck: vi.isShortDeck,
            isPotLimit: vi.isPotLimit,
            isAoF: vi.isAoF,
            isOmahaFamily: vi.isOmahaFamily,
            holeSize: vi.holeSize,
            foldPenaltyEnabled: vi.foldPenaltyEnabled,
            topCardLabel: vi.topCardLabel,
            rulesSummary: vi.rulesSummary,
          }
        : null,
      handCount: report?.handCount || 0,
      netChips: st.netChips,
      netBB: st.netBB,
      bbPer100: st.bbPer100,
      vpip: st.vpip,
      pfr: st.pfr,
      vpipPfrGap: st.vpipPfrGap,
      rfi: st.rfi,
      threeBet: st.threeBet,
      foldToThreeBet: st.foldToThreeBet,
      cbet: st.cbet,
      turnBarrel: st.turnBarrel,
      foldToCbet: st.foldToCbet,
      af: Number.isFinite(st.af) ? st.af : 'inf',
      wtsd: st.wtsd,
      wsd: st.wsd,
      wwsf: st.wwsf,
      ...(st.ip ? { indianPokerStats: {
        entryPct: st.ip.entryPct,
        aggRaisePct: st.ip.aggRaisePct,
        passiveCallPct: st.ip.passiveCallPct,
        foldPct: st.ip.foldPct,
        checkPct: st.ip.checkPct,
        wtsd: st.ip.wtsd,
        wsd: st.ip.wsd,
        penaltiesPaid: st.ip.penaltiesPaid,
        penaltyEvents: st.ip.penaltyEvents,
      } } : {}),
      topLeaks: (report?.leaks || []).slice(0, 6).map((l) => ({
        headline: l.headline,
        severity: l.severity,
        metric: l.metric,
        actual: l.actual,
        target: l.target,
      })),
    };
  }, [report, vi]);

  const runLocalReport = () => {
    const localReport = generateLocalCoachReport(report, heroName, sessionTitle);
    const payload = { report: localReport, engine: 'local', generatedAt: Date.now() };
    setCoachData(payload);
    setDrillAnswers({});
    writeCache(cacheKey, payload);
  };

  const handleGenerate = async () => {
    if (!report || report.handCount <= 0 || loading) return;
    setError('');
    setFallbackNotice('');

    if (engineMode === 'local') {
      runLocalReport();
      return;
    }

    setLoading(true);
    try {
      const notable = [
        ...(report.biggestLosses || []).slice(0, 3),
        ...(report.biggestWins || []).slice(0, 3),
      ]
        .map((item) => summarizeHandForCoach(item, heroName))
        .filter(Boolean);

      const res = await fetch('/api/coach/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          heroName,
          sessionTitle,
          handCount: report.handCount,
          variantInfo: compactSummary.variantInfo,
          stats: compactSummary,
          positionalBreakdown: report.positionalBreakdown || [],
          leaks: (report.leaks || []).map((l) => ({
            headline: l.headline,
            severity: l.severity,
            metric: l.metric,
            actual: l.actual,
            target: l.target,
            sampleCount: l.sampleCount,
            explanation: l.explanation,
          })),
          notableHands: notable,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (res.status === 402 || res.status === 503) {
        setFallbackNotice(
          res.status === 402
            ? 'Gemini AI credits are depleted — used the free Built-in GTO Coach instead.'
            : 'Gemini AI is not configured — used the free Built-in GTO Coach instead.'
        );
        runLocalReport();
        return;
      }
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || `Request failed (${res.status})`);
      }

      const payload = { report: json.report, engine: 'gemini', generatedAt: json.generatedAt || Date.now() };
      setCoachData(payload);
      setDrillAnswers({});
      writeCache(cacheKey, payload);
    } catch (e) {
      setError(e?.message || 'Could not generate AI coaching report.');
    } finally {
      setLoading(false);
    }
  };

  const handleAsk = async (e) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || asking) return;
    setAskError('');
    const nextHistory = [...messages, { role: 'user', text: q }];
    setMessages(nextHistory);
    setQuestion('');

    if (engineMode === 'local') {
      const reply = answerCoachQuestionLocally({ question: q, heroName, report });
      setMessages([...nextHistory, { role: 'assistant', text: reply, engine: 'local' }]);
      return;
    }

    setAsking(true);
    try {
      const res = await fetch('/api/coach/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          heroName,
          sessionTitle,
          summary: compactSummary,
          history: messages.slice(-6),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402 || res.status === 503) {
        const reply = answerCoachQuestionLocally({ question: q, heroName, report });
        setFallbackNotice(
          res.status === 402
            ? 'Gemini AI credits are depleted — answered with the free Built-in GTO Coach.'
            : 'Gemini AI is not configured — answered with the free Built-in GTO Coach.'
        );
        setMessages([...nextHistory, { role: 'assistant', text: reply, engine: 'local' }]);
        return;
      }
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || `Request failed (${res.status})`);
      }
      setMessages([...nextHistory, { role: 'assistant', text: json.answer, engine: 'gemini' }]);
    } catch (err) {
      setAskError(err?.message || 'Failed to get answer from AI Coach.');
    } finally {
      setAsking(false);
    }
  };

  if (!report || report.handCount === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-[#12161f] p-8 text-center space-y-2">
        <Sparkles size={26} className="mx-auto text-slate-500" />
        <div className="text-sm font-semibold text-slate-300">No hands available to coach yet</div>
        <p className="text-xs text-slate-500">
          Finish a game or log hands to unlock AI-powered GTO coaching and leak diagnostics.
        </p>
      </div>
    );
  }

  const ai = coachData?.report || null;

  return (
    <div className="space-y-4 text-slate-100">
      {/* Top CTA Bar */}
      <div className="rounded-2xl border border-emerald-500/30 bg-[#12161f] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-white flex-wrap">
            {engineMode === 'local' ? (
              <Cpu size={17} className="text-emerald-400 shrink-0" />
            ) : (
              <Sparkles size={17} className="text-amber-400 shrink-0" />
            )}
            <span>Post-Session GTO Coach</span>
            {vi?.shortLabel && (
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-950/60 border border-amber-500/40 text-amber-200">
                {vi.shortLabel}
              </span>
            )}
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-300">
              {engineMode === 'local' ? 'Free · Built-in' : 'Gemini AI'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Coaching <strong className="text-white">{heroName}</strong> across{' '}
            <strong className="text-white">{report.handCount}</strong> hand{report.handCount === 1 ? '' : 's'} —
            reviews your leaks, biggest pots, and generates tailored drills.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#0b0e14] p-0.5 border border-slate-800 gap-0.5">
            <button
              type="button"
              onClick={() => setEngineMode('local')}
              className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                engineMode === 'local' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
              title="Instant offline rule-based coach (zero API credits)"
            >
              Built-in
            </button>
            <button
              type="button"
              onClick={() => setEngineMode('gemini')}
              className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                engineMode === 'gemini' ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'
              }`}
              title="Live Gemini AI coach (uses project API credits; falls back cleanly if depleted)"
            >
              Gemini AI
            </button>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors shadow"
          >
            {loading ? (
              <>
                <Loader2 size={15} className="animate-spin" /> Analyzing...
              </>
            ) : ai ? (
              <>
                <RefreshCw size={14} /> Regenerate Report
              </>
            ) : (
              <>
                <Sparkles size={15} /> Generate Report
              </>
            )}
          </button>
        </div>
      </div>

      {fallbackNotice && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
          <Cpu size={14} className="text-amber-400 shrink-0" />
          <span>{fallbackNotice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200 flex items-start gap-2">
          <AlertTriangle size={15} className="text-rose-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {!ai && !loading && (
        <div className="rounded-2xl border border-slate-800 bg-[#12161f] p-6 text-center space-y-2">
          <Brain size={28} className="mx-auto text-emerald-400" />
          <div className="text-sm font-bold text-white">Ready for your GTO breakdown</div>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Click <strong className="text-white">Generate Report</strong> to get a letter grade, prioritized leaks with exact EV adjustments, hand-by-hand reviews, and custom quiz drills.
          </p>
        </div>
      )}

      {ai && (
        <>
          {/* Headline & Grade */}
          <div className="rounded-2xl border border-slate-800 bg-[#12161f] p-4 flex flex-col sm:flex-row sm:items-center gap-4">
            <div
              className={`w-16 h-16 shrink-0 rounded-2xl border flex flex-col items-center justify-center font-black ${
                GRADE_STYLE[ai.grade] || GRADE_STYLE.B
              }`}
            >
              <span className="text-[10px] uppercase tracking-wider opacity-80">Grade</span>
              <span className="text-2xl leading-none font-mono">{ai.grade}</span>
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-sm sm:text-base font-bold text-white">{ai.headline}</div>
              {coachData?.generatedAt && (
                <div className="text-[11px] text-slate-500">
                  {coachData.engine === 'gemini' ? 'Gemini AI' : 'Built-in GTO Coach (offline, free)'} ·{' '}
                  {new Date(coachData.generatedAt).toLocaleString()}
                </div>
              )}
            </div>
          </div>

          {/* Strengths & Next-Session Action Plan */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-emerald-500/25 bg-[#12161f] p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 size={14} /> Strengths
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-200 list-disc pl-4">
                {(ai.strengths || []).map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-sky-500/25 bg-[#12161f] p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                <ClipboardList size={14} /> Next-Game Action Plan
              </h3>
              <ol className="space-y-1.5 text-xs text-slate-200 list-decimal pl-4">
                {(ai.actionPlan || []).map((a, idx) => (
                  <li key={idx}>{a}</li>
                ))}
              </ol>
            </div>
          </div>

          {/* Priority Leaks */}
          {ai.priorityLeaks?.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Target size={15} className="text-amber-400" /> Priority Leaks
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ai.priorityLeaks.map((lk, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl border p-4 space-y-2 ${
                      SEVERITY_STYLE[lk.severity] || SEVERITY_STYLE.medium
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm font-bold text-white">{lk.title}</div>
                      <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border border-current shrink-0">
                        {lk.estimatedBbImpact}
                      </span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">{lk.evidence}</p>
                    <div className="text-xs text-emerald-300 font-medium pt-1 border-t border-white/10">
                      GTO Fix: {lk.gtoAdjustment}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Hand-by-Hand Reviews */}
          {ai.handReviews?.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Play size={14} className="text-emerald-400" /> Key Hand Reviews
              </h3>
              <div className="space-y-2.5">
                {ai.handReviews.map((hr, idx) => (
                  <div key={idx} className="rounded-2xl border border-slate-800 bg-[#12161f] p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-slate-400">
                          Hand #{hr.handNumber}
                        </span>
                        <span className="text-sm font-bold text-white">{hr.title}</span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                            VERDICT_STYLE[hr.verdict] || VERDICT_STYLE.mixed
                          }`}
                        >
                          {hr.verdict}
                        </span>
                        <span className="text-[11px] text-slate-400">{hr.keyStreet}</span>
                      </div>
                      {onReplayHand && hr.handNumber > 0 && (
                        <button
                          type="button"
                          onClick={() => onReplayHand(hr.handNumber)}
                          className="px-2.5 py-1 rounded-lg bg-[#0b0e14] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                        >
                          <Play size={11} className="text-emerald-400" /> Replay
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{hr.analysis}</p>
                    <div className="text-xs text-amber-300 font-medium">
                      Preferred Line: {hr.betterLine}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Interactive Drills */}
          {ai.drills?.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Brain size={15} className="text-sky-400" /> Custom Spot Drills
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ai.drills.map((d, di) => {
                  const chosen = drillAnswers[di];
                  const answered = chosen !== undefined;
                  return (
                    <div key={di} className="rounded-2xl border border-slate-800 bg-[#12161f] p-4 space-y-3">
                      <p className="text-xs font-semibold text-white leading-relaxed">{d.prompt}</p>
                      <div className="space-y-1.5">
                        {d.options.map((opt, oi) => {
                          let cls = 'bg-[#0b0e14] border-slate-700 text-slate-200 hover:border-slate-500';
                          if (answered) {
                            if (oi === d.correctIndex) {
                              cls = 'bg-emerald-950/50 border-emerald-500/60 text-emerald-200';
                            } else if (oi === chosen) {
                              cls = 'bg-rose-950/50 border-rose-500/60 text-rose-200';
                            } else {
                              cls = 'bg-[#0b0e14] border-slate-800 text-slate-500';
                            }
                          }
                          return (
                            <button
                              key={oi}
                              type="button"
                              onClick={() => setDrillAnswers((prev) => ({ ...prev, [di]: oi }))}
                              className={`w-full text-left px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${cls}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <div className="text-xs text-slate-300 border-t border-slate-800 pt-2">
                          <strong className={chosen === d.correctIndex ? 'text-emerald-300' : 'text-amber-300'}>
                            {chosen === d.correctIndex ? 'Spot on. ' : 'Not quite. '}
                          </strong>
                          {d.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Follow-up Q&A */}
      <div className="rounded-2xl border border-slate-800 bg-[#12161f] p-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <MessageSquare size={14} className="text-emerald-400" /> Ask the Coach
        </h3>

        {messages.length > 0 && (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-emerald-600/20 border border-emerald-500/30 text-white ml-8'
                    : 'bg-[#0b0e14] border border-slate-800 text-slate-200 mr-8'
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider opacity-70 mb-0.5">
                  {m.role === 'user' ? heroName : m.engine === 'gemini' ? 'Gemini AI Coach' : 'Built-in GTO Coach'}
                </div>
                {m.text}
              </div>
            ))}
          </div>
        )}

        {askError && <div className="text-xs text-rose-300">{askError}</div>}

        <form onSubmit={handleAsk} className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
            placeholder={
              vi?.isIndianPoker
                ? 'Ask about entry %, bet/raise %, showdown reads, fold penalty, or a hand...'
                : vi?.isBombPot
                ? 'Ask about multiway showdown %, aggression, or a bomb pot hand...'
                : vi?.isAoF
                ? 'Ask about shove %, seat winrate, or an all-in hand...'
                : 'Ask about a sizing spot, leak, or hand from this game...'
            }
            className="flex-1 rounded-xl bg-[#0b0e14] border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {asking ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
