import { GoogleGenAI } from '@google/genai';
import type { Express, Request, Response } from 'express';

const MODEL_NAME = 'gemini-helium';

const COACH_REPORT_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string', description: 'Crisp 1-sentence executive coaching summary' },
    grade: { type: 'string', enum: ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F'] },
    strengths: {
      type: 'array',
      items: { type: 'string' },
      description: '2 to 4 concrete things the player did well based on the stats and hands',
    },
    priorityLeaks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          evidence: { type: 'string' },
          gtoAdjustment: { type: 'string' },
          estimatedBbImpact: { type: 'string' },
        },
        required: ['title', 'severity', 'evidence', 'gtoAdjustment', 'estimatedBbImpact'],
      },
      description: '2 to 4 highest-EV leaks to fix first',
    },
    handReviews: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          handNumber: { type: 'number' },
          title: { type: 'string' },
          verdict: { type: 'string', enum: ['strong', 'mixed', 'mistake', 'blunder'] },
          keyStreet: { type: 'string' },
          analysis: { type: 'string' },
          betterLine: { type: 'string' },
        },
        required: ['handNumber', 'title', 'verdict', 'keyStreet', 'analysis', 'betterLine'],
      },
      description: 'Specific reviews of the provided notable hands',
    },
    actionPlan: {
      type: 'array',
      items: { type: 'string' },
      description: '3 concrete, actionable rules to follow in the next session',
    },
    drills: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          prompt: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          correctIndex: { type: 'number' },
          explanation: { type: 'string' },
        },
        required: ['prompt', 'options', 'correctIndex', 'explanation'],
      },
      description: '2 quick multiple-choice GTO quiz spots tailored to the player leaks',
    },
  },
  required: ['headline', 'grade', 'strengths', 'priorityLeaks', 'handReviews', 'actionPlan', 'drills'],
};

const COACH_SYSTEM_INSTRUCTION = `You are an elite, direct, and practical poker coach reviewing a player's completed game or bot game.
Analyze ONLY the provided session statistics, variant rules, positional breakdown, automated leak findings, and notable hand logs.
CRITICAL VARIANT RULE: Strictly follow the exact poker variant specified in variantInfo (including rulesSummary). Never copy No-Limit Hold'em (NLH) advice into non-NLH games:
- Indian Poker: 1 outward-facing forehead card the player cannot see, NO community board, single betting round. NEVER mention preflop, postflop, flop, turn, river, c-bets, 3-bet charts, offsuit aces, broadways, suited connectors, gappers, or opening charts. Focus on visible opponent forehead cards, single-street bet/raise pressure, pot odds, calling vs folding discipline, tells, and top-card fold penalties when active.
- Bomb Pot / Double Board Bomb Pot: mandatory ante, NO preflop betting round. NEVER advise on preflop VPIP, PFR, open-limping, or 3-betting; focus purely on multiway postflop nut advantage and (for double board) scoop/quartering discipline.
- All-In or Fold (AoF): only shove or fold preflop. NEVER mention limping, flat-calling, c-bets, turn barrels, or river bluff-catching.
- Omaha / PLO (4/5/6/PLO8/Dramaha): Pot-Limit sizing, multi-card nuttedness, redraws, wraps, and suit synergy. NEVER give 2-card NLH hand examples (e.g., A5s, KJo, 77–TT), 2.5 BB open sizing, or NLH overbet sizing.
- Short Deck (6+): 36-card deck (2–5 removed), ante-heavy structure, flush beats full house. Do not apply 52-card NLH tightness or standard BB open sizing blindly.
- Special community-board variants (Pineapple, Super Hold'em, Ocean, Red River, Deuces Wild, etc.): tailor hand evaluation and drills to that variant's exact rules instead of assuming plain 2-card Hold'em.
Be honest about small sample sizes (do not overreact to tiny samples; explicitly note variance when sample < 25 hands).
Give crisp, concrete advice using exact frequencies, positions, bet sizes appropriate for the variant, and accurate drills.
Avoid fluff, generic clichés, or inventing hands/numbers not present in the data.`;

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function resolveUpstreamStatus(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; statusCode?: number; message?: string };
  const rawStatus = Number(anyErr?.status || anyErr?.statusCode || 0);
  const msg = String(anyErr?.message || 'AI coaching request failed.');
  if (rawStatus === 402 || /prepayment credits are depleted|credits are depleted/i.test(msg)) {
    return {
      status: 402,
      message:
        'AI Coach prepayment credits are depleted for this project. Add funds or update billing in Google AI Studio (aistudio.google.com/billing) to re-enable coaching.',
    };
  }
  if (rawStatus === 429 || /rate.?limit|quota/i.test(msg)) {
    return { status: 429, message: 'AI Coach rate limit reached. Please wait a moment and try again.' };
  }
  if (rawStatus >= 400 && rawStatus < 600) {
    return { status: rawStatus, message: msg };
  }
  return { status: 502, message: msg };
}

function clampString(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function normalizeCoachReport(parsed: Record<string, any>) {
  const safeGrade = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F'].includes(parsed?.grade)
    ? parsed.grade
    : 'B';
  return {
    headline: clampString(parsed?.headline || 'Session review complete.', 320),
    grade: safeGrade,
    strengths: Array.isArray(parsed?.strengths)
      ? parsed.strengths.slice(0, 5).map((s) => clampString(s, 260)).filter(Boolean)
      : [],
    priorityLeaks: Array.isArray(parsed?.priorityLeaks)
      ? parsed.priorityLeaks.slice(0, 5).map((l: any) => ({
          title: clampString(l?.title || 'Leak', 120),
          severity: ['high', 'medium', 'low'].includes(l?.severity) ? l.severity : 'medium',
          evidence: clampString(l?.evidence, 300),
          gtoAdjustment: clampString(l?.gtoAdjustment, 360),
          estimatedBbImpact: clampString(l?.estimatedBbImpact || 'Variable', 80),
        }))
      : [],
    handReviews: Array.isArray(parsed?.handReviews)
      ? parsed.handReviews.slice(0, 6).map((h: any) => ({
          handNumber: Number(h?.handNumber) || 0,
          title: clampString(h?.title || 'Reviewed Hand', 120),
          verdict: ['strong', 'mixed', 'mistake', 'blunder'].includes(h?.verdict) ? h.verdict : 'mixed',
          keyStreet: clampString(h?.keyStreet || 'Postflop', 60),
          analysis: clampString(h?.analysis, 500),
          betterLine: clampString(h?.betterLine, 360),
        }))
      : [],
    actionPlan: Array.isArray(parsed?.actionPlan)
      ? parsed.actionPlan.slice(0, 5).map((a) => clampString(a, 240)).filter(Boolean)
      : [],
    drills: Array.isArray(parsed?.drills)
      ? parsed.drills.slice(0, 3).map((d: any) => {
          const options = Array.isArray(d?.options)
            ? d.options.slice(0, 4).map((o: unknown) => clampString(o, 180)).filter(Boolean)
            : [];
          const idx = Number(d?.correctIndex);
          return {
            prompt: clampString(d?.prompt, 380),
            options,
            correctIndex: Number.isInteger(idx) && idx >= 0 && idx < options.length ? idx : 0,
            explanation: clampString(d?.explanation, 360),
          };
        }).filter((d) => d.prompt && d.options.length >= 2)
      : [],
  };
}

export function registerCoachRoutes(app: Express) {
  app.post('/api/coach/analyze', async (req: Request, res: Response) => {
    const client = getClient();
    if (!client) {
      res.status(503).json({
        error: 'AI Coach is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = req.body || {};
    const heroName = clampString(body.heroName || 'You', 48);
    const sessionTitle = clampString(body.sessionTitle || 'Completed Game', 120);
    const handCount = Number(body.handCount) || 0;

    if (handCount <= 0) {
      res.status(400).json({ error: 'At least one hand is required for coaching analysis.' });
      return;
    }

    const variantInfo = body.variantInfo && typeof body.variantInfo === 'object' ? body.variantInfo : null;

    const compactPayload = {
      heroName,
      sessionTitle,
      handCount,
      variantInfo,
      stats: body.stats && typeof body.stats === 'object' ? body.stats : {},
      positionalBreakdown: Array.isArray(body.positionalBreakdown)
        ? body.positionalBreakdown.slice(0, 10)
        : [],
      automatedLeaks: Array.isArray(body.leaks) ? body.leaks.slice(0, 10) : [],
      notableHands: Array.isArray(body.notableHands) ? body.notableHands.slice(0, 6) : [],
    };

    try {
      const interaction = await client.interactions.create({
        model: MODEL_NAME,
        store: false,
        system_instruction: COACH_SYSTEM_INSTRUCTION,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: COACH_REPORT_SCHEMA,
        },
        input: `Analyze this poker session for ${heroName}. Return structured JSON strictly matching the schema.\n\nSESSION_DATA:\n${JSON.stringify(compactPayload)}`,
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        res.status(502).json({ error: 'AI Coach returned an empty response. Please try again.' });
        return;
      }

      let parsed: Record<string, any>;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'AI Coach returned malformed JSON. Please try again.' });
        return;
      }

      res.json({
        ok: true,
        report: normalizeCoachReport(parsed),
        generatedAt: Date.now(),
      });
    } catch (err) {
      console.error('[coach/analyze] Error:', err);
      const { status, message } = resolveUpstreamStatus(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/coach/ask', async (req: Request, res: Response) => {
    const client = getClient();
    if (!client) {
      res.status(503).json({
        error: 'AI Coach is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = req.body || {};
    const question = clampString(body.question, 600);
    if (!question) {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }

    const heroName = clampString(body.heroName || 'You', 48);
    const sessionTitle = clampString(body.sessionTitle || 'Completed Game', 120);
    const summary = body.summary && typeof body.summary === 'object' ? body.summary : {};
    const history = Array.isArray(body.history)
      ? body.history
          .slice(-8)
          .map((m: any) => `${m?.role === 'assistant' ? 'Coach' : 'Player'}: ${clampString(m?.text, 500)}`)
          .join('\n')
      : '';

    const variantLabel = summary?.variantInfo?.label ? ` [${summary.variantInfo.label}]` : '';
    const rulesLine = summary?.variantInfo?.rulesSummary
      ? `Variant rules (follow strictly): ${summary.variantInfo.rulesSummary}`
      : '';

    const prompt = [
      `Context for ${heroName}'s game "${sessionTitle}"${variantLabel}:`,
      rulesLine,
      JSON.stringify(summary),
      history ? `\nRecent conversation:\n${history}` : '',
      `\nPlayer follow-up question: ${question}`,
      '\nAnswer concisely in 2-5 sentences with concrete, variant-accurate poker reasoning and sizing advice.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await client.interactions.create({
        model: MODEL_NAME,
        store: false,
        system_instruction: COACH_SYSTEM_INSTRUCTION,
        input: prompt,
      });

      const answer = (interaction.output_text || '').trim();
      if (!answer) {
        res.status(502).json({ error: 'AI Coach returned an empty reply. Please try again.' });
        return;
      }

      res.json({ ok: true, answer });
    } catch (err) {
      console.error('[coach/ask] Error:', err);
      const { status, message } = resolveUpstreamStatus(err);
      res.status(status).json({ error: message });
    }
  });
}
