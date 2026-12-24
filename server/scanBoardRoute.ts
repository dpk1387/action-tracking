import express from 'express';
import { GoogleGenAI } from '@google/genai';
import type { Express, Request, Response } from 'express';

const MODEL_NAME = 'gemini-helium';
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_DECODED_BYTES = 6 * 1024 * 1024; // 6 MB decoded cap
const MAX_BASE64_LENGTH = Math.ceil((MAX_DECODED_BYTES * 4) / 3) + 64;

const STANDARD_RANKS = new Set(['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2']);
const SHORT_20_RANKS = new Set(['A', 'T', '9', '8', '7', '6', '5', '4', '3', '2']);
const SHORT_DECK_RANKS = new Set(['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6']);
const VALID_SUITS = new Set(['s', 'h', 'd', 'c']);

const SCAN_BOARD_SCHEMA = {
  type: 'object',
  properties: {
    board: {
      type: 'array',
      description: 'Community board cards visible in the center of the table, ordered left-to-right (flop, turn, river). Empty array if no board cards are visible.',
      items: {
        type: 'object',
        properties: {
          rank: { type: 'string', description: 'Card rank: A, K, Q, J, T, 9, 8, 7, 6, 5, 4, 3, 2, or JK for joker.' },
          suit: { type: 'string', description: 'Suit: s (spades), h (hearts), d (diamonds), c (clubs), r (red joker), b (black joker), or empty string if unreadable.' },
        },
        required: ['rank', 'suit'],
      },
    },
    holeGroups: {
      type: 'array',
      description: 'Distinct players\' face-up hole card hands visible in the photo (excluding community board cards), ordered roughly clockwise or left-to-right.',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string', description: 'Short visual label to help the user tell hands apart, e.g. "Left hand", "Bottom right", "Top seat".' },
          positionHint: { type: 'string', description: 'Brief visual cue describing where these cards sit in the photo, e.g. "near top edge", "lower left corner".' },
          cards: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                rank: { type: 'string', description: 'Card rank: A, K, Q, J, T, 9, 8, 7, 6, 5, 4, 3, 2, or JK for joker.' },
                suit: { type: 'string', description: 'Suit: s (spades), h (hearts), d (diamonds), c (clubs), r (red joker), b (black joker), or empty string if unreadable.' },
              },
              required: ['rank', 'suit'],
            },
          },
        },
        required: ['label', 'positionHint', 'cards'],
      },
    },
    warnings: {
      type: 'string',
      description: 'Short plain-language warning if any card was blurry, glared, partially covered, or uncertain. Empty string if clear.',
    },
  },
  required: ['board', 'holeGroups', 'warnings'],
};

const SCAN_SYSTEM_INSTRUCTION = `You are a high-accuracy playing card reader for live poker tables.
Carefully inspect the photo and identify ONLY cards that are clearly face-up and readable.
Separate the community BOARD cards (usually centered in a horizontal row of 3 to 6 cards) from individual players' HOLE CARD hands (usually grouped in pairs or small clusters closer to the edges/seats).
For Indian Poker / forehead cards where there is no community board, put ALL visible face-up cards into holeGroups (one card per player group) and return an empty board array.
Rules:
- Use rank codes: A, K, Q, J, T (for 10), 9, 8, 7, 6, 5, 4, 3, 2, JK (for Joker).
- Use suit codes: s (spades ♠), h (hearts ♥), d (diamonds ♦), c (clubs ♣). For Jokers use r (red) or b (black).
- Look closely at red vs black and spade vs club and heart vs diamond pips/indices; four-color decks may show diamonds as blue and clubs as green.
- Never invent or guess face-down/hidden cards. Only report cards you can actually read.
- If glare, blur, or overlap makes a card uncertain, mention it briefly in warnings.`;

interface CleanCard {
  rank: string;
  suit: string;
}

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
  const msg = String(anyErr?.message || 'Board scan request failed.');
  if (rawStatus === 402 || /prepayment credits are depleted|credits are depleted/i.test(msg)) {
    return {
      status: 402,
      message:
        'Prepayment credits are depleted for this project. Add funds or update billing in Google AI Studio to use photo scanning.',
    };
  }
  if (rawStatus === 429 || /rate.?limit|quota/i.test(msg)) {
    return { status: 429, message: 'Scan rate limit reached. Please wait a moment and try again.' };
  }
  if (rawStatus >= 400 && rawStatus < 600) {
    return { status: rawStatus, message: msg };
  }
  return { status: 502, message: msg };
}

function normalizeRank(raw: unknown, opts: { isIndianPoker: boolean; short20: boolean; shortDeck: boolean; allowJokers: boolean }): string | null {
  let r = String(raw ?? '').trim().toUpperCase();
  if (r === '10') r = 'T';
  if (r === '1' && opts.isIndianPoker) r = 'A';
  if (r === 'JOKER' || r === 'JK' || r === 'JKR') {
    return opts.allowJokers ? 'JK' : null;
  }
  if (r === 'ACE') r = 'A';
  if (r === 'KING') r = 'K';
  if (r === 'QUEEN') r = 'Q';
  if (r === 'JACK') r = 'J';
  if (r === 'TEN') r = 'T';
  if (opts.short20) return SHORT_20_RANKS.has(r) ? r : null;
  if (opts.shortDeck) return SHORT_DECK_RANKS.has(r) ? r : null;
  return STANDARD_RANKS.has(r) ? r : null;
}

function normalizeSuit(raw: unknown, rank: string, opts: { isRankOnly: boolean; allowJokers: boolean }): string | null {
  if (opts.isRankOnly) return '';
  const s = String(raw ?? '').trim().toLowerCase();
  if (rank === 'JK') {
    if (!opts.allowJokers) return null;
    if (s === 'r' || s === 'red' || s === 'h' || s === 'd') return 'r';
    if (s === 'b' || s === 'black' || s === 's' || s === 'c') return 'b';
    return 'b';
  }
  if (s === 's' || s === 'spade' || s === 'spades' || s === '♠') return 's';
  if (s === 'h' || s === 'heart' || s === 'hearts' || s === '♥') return 'h';
  if (s === 'd' || s === 'diamond' || s === 'diamonds' || s === '♦') return 'd';
  if (s === 'c' || s === 'club' || s === 'clubs' || s === '♣') return 'c';
  return VALID_SUITS.has(s) ? s : null;
}

function cleanCardList(
  rawList: unknown,
  maxCards: number,
  opts: { isIndianPoker: boolean; isRankOnly: boolean; short20: boolean; shortDeck: boolean; allowJokers: boolean },
  seenGlobal?: Set<string>
): CleanCard[] {
  if (!Array.isArray(rawList)) return [];
  const out: CleanCard[] = [];
  for (const item of rawList) {
    if (out.length >= maxCards) break;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rank = normalizeRank(obj.rank, opts);
    if (!rank) continue;
    const suit = normalizeSuit(obj.suit, rank, opts);
    if (suit === null) continue;
    if (!opts.isRankOnly && seenGlobal) {
      const key = `${rank}${suit}`;
      if (seenGlobal.has(key)) continue;
      seenGlobal.add(key);
    }
    out.push({ rank, suit });
  }
  return out;
}

export function registerScanBoardRoute(app: Express) {
  app.post('/api/scan-board', express.json({ limit: '8mb' }), async (req: Request, res: Response) => {
    const ai = getClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawMime = String(body.mimeType || '').trim().toLowerCase();
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({ ok: false, error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP photo.' });
      return;
    }

    let base64 = String(body.imageBase64 || '').trim();
    const dataPrefixMatch = base64.match(/^data:image\/[a-zA-Z0-9+.-]+;base64,(.+)$/);
    if (dataPrefixMatch) {
      base64 = dataPrefixMatch[1];
    }
    base64 = base64.replace(/\s+/g, '');

    if (!base64 || base64.length < 120) {
      res.status(400).json({ ok: false, error: 'Image data is empty or invalid.' });
      return;
    }
    if (base64.length > MAX_BASE64_LENGTH || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
      res.status(400).json({ ok: false, error: 'Image is too large or malformed. Please try a smaller photo.' });
      return;
    }

    const variant = String(body.variant || 'nlh').trim().slice(0, 40);
    const isIndianPoker = Boolean(body.isIndianPoker);
    const isRankOnly = Boolean(body.isRankOnly);
    const short20 = isIndianPoker && body.ipDeckType === 'short_20';
    const shortDeck = variant === 'short_deck';
    const allowJokers = isIndianPoker && Boolean(body.allowJokers);
    const holeSize = Math.max(1, Math.min(6, Math.round(Number(body.holeSize) || (isIndianPoker ? 1 : 2))));
    const expectedBoardLen = isIndianPoker
      ? 0
      : Math.max(3, Math.min(6, Math.round(Number(body.expectedBoardLen) || 5)));
    const playerCount = Math.max(1, Math.min(12, Math.round(Number(body.playerCount) || 9)));

    const opts = { isIndianPoker, isRankOnly, short20, shortDeck, allowJokers };

    const promptLines = isIndianPoker
      ? [
          `Variant: Indian Poker (1 face-up card per player, NO community board).`,
          short20 ? 'Deck: 20-Card Short Deck (ranks A=1 through 10 only).' : 'Deck: Standard 52-card deck.',
          allowJokers ? 'Jokers may appear.' : 'No jokers expected.',
          'Return an empty board array and put each visible player card as a separate entry in holeGroups.',
        ]
      : [
          `Poker variant: ${variant}.`,
          `Expected community board size: up to ${expectedBoardLen} cards in the center.`,
          `Expected hole cards per player: ${holeSize} cards per player group (if any hole cards are face-up in frame).`,
          shortDeck ? 'Short deck: only ranks 6 through A exist.' : '',
          `Active players at table: up to ${playerCount}.`,
          'Read all clearly visible face-up board cards in order, plus any clearly visible face-up player hole card hands grouped separately.',
        ].filter(Boolean);

    try {
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64,
          },
          {
            type: 'text',
            text: promptLines.join(' '),
          },
        ],
        system_instruction: SCAN_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SCAN_BOARD_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim() || '';
      if (!rawText) {
        res.status(502).json({ ok: false, error: 'Model returned an empty response. Please retake the photo with clearer lighting.' });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({ ok: false, error: 'Could not read structured card data from the photo. Please try again.' });
        return;
      }

      const seenGlobal = new Set<string>();
      const board = isIndianPoker
        ? []
        : cleanCardList(parsed.board, expectedBoardLen, opts, seenGlobal);

      const rawGroups = Array.isArray(parsed.holeGroups) ? parsed.holeGroups : [];
      const holeGroups: Array<{ label: string; positionHint: string; cards: CleanCard[] }> = [];
      for (let i = 0; i < rawGroups.length && holeGroups.length < 12; i += 1) {
        const g = rawGroups[i];
        if (!g || typeof g !== 'object') continue;
        const gObj = g as Record<string, unknown>;
        const cards = cleanCardList(gObj.cards, holeSize, opts, seenGlobal);
        if (!cards.length) continue;
        holeGroups.push({
          label: String(gObj.label || `Hand ${holeGroups.length + 1}`).trim().slice(0, 36),
          positionHint: String(gObj.positionHint || '').trim().slice(0, 60),
          cards,
        });
      }

      const warnings = String(parsed.warnings || '').trim().slice(0, 280);

      res.json({
        ok: true,
        board,
        holeGroups,
        warnings,
      });
    } catch (err) {
      const { status, message } = resolveUpstreamStatus(err);
      res.status(status).json({ ok: false, error: message });
    }
  });
}
