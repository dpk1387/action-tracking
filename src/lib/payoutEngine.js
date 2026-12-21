/**
 * Tournament Payout Engine
 *
 * Computes prize pool distributions based on total players, buy-in amount,
 * and a flexible payout configuration array.
 *
 * Supports:
 * - Specific rank (e.g. 1)
 * - Rank range (e.g. "3-5" or [3, 5])
 * - Percentage bracket (e.g. "next 2% of field", "top 10%", "2%")
 * - Fixed dollar amounts or pool percentage payouts
 * - Dual percentage brackets (allocates chunk of pool divided evenly across bracket players)
 * - Consolidated bracket formatting so ranges like 4-7th display cleanly once as 12% ($51 each)
 * - Simultaneous elimination toggle (true: split pooled bracket cash evenly; false: stack-based linear rank)
 * - Default table-based payouts:
 *   1 table: top 3 (50%, 30%, 20%)
 *   2 tables: top 4 (45%, 25%, 18%, 12%)
 *   3 tables: top 5 (40%, 25%, 17%, 11%, 7%)
 */

export function getDefaultPayoutConfig(tablesCount = 1) {
  const t = Math.max(1, Number(tablesCount) || 1);
  if (t === 1) {
    return [
      { rank: 1, payout: { type: 'percent', value: 50 } },
      { rank: 2, payout: { type: 'percent', value: 30 } },
      { rank: 3, payout: { type: 'percent', value: 20 } },
    ];
  }
  if (t === 2) {
    return [
      { rank: 1, payout: { type: 'percent', value: 45 } },
      { rank: 2, payout: { type: 'percent', value: 25 } },
      { rank: 3, payout: { type: 'percent', value: 18 } },
      { rank: 4, payout: { type: 'percent', value: 12 } },
    ];
  }
  if (t === 3) {
    return [
      { rank: 1, payout: { type: 'percent', value: 40 } },
      { rank: 2, payout: { type: 'percent', value: 25 } },
      { rank: 3, payout: { type: 'percent', value: 17 } },
      { rank: 4, payout: { type: 'percent', value: 11 } },
      { rank: 5, payout: { type: 'percent', value: 7 } },
    ];
  }
  // 4+ tables scaling
  return [
    { rank: 1, payout: { type: 'percent', value: 36 } },
    { rank: 2, payout: { type: 'percent', value: 22 } },
    { rank: 3, payout: { type: 'percent', value: 15 } },
    { rank: 4, payout: { type: 'percent', value: 10 } },
    { rank: 5, payout: { type: 'percent', value: 7 } },
    { rank: 6, payout: { type: 'percent', value: 5 } },
    { rank: 7, payout: { type: 'percent', value: 3 } },
    { rank: 8, payout: { type: 'percent', value: 2 } },
  ];
}

const PRESET_PAYOUT_PERCENTAGES = {
  1: [100],
  2: [65, 35],
  3: [50, 30, 20],
  4: [45, 25, 18, 12],
  5: [40, 25, 17, 11, 7],
  6: [38, 24, 15, 10, 7, 6],
  7: [37, 23, 15, 10, 7, 5, 3],
  8: [36, 22, 15, 10, 7, 5, 3, 2],
};

export function buildTournamentBrackets(targetPlaces, totalPlayers = 10) {
  const field = Math.max(targetPlaces, Math.round(Number(totalPlayers) || 10));
  const brackets = [];
  let curr = 1;

  // Bracket step sizes scale dynamically with field size (avoiding overly coarse steps in smaller fields)
  const step10_18 = field <= 30 ? 1 : field <= 60 ? 2 : 3;
  const step19_90 = field <= 80 ? 3 : field <= 200 ? 5 : 9;
  const step91_270 = field <= 400 ? 9 : field <= 800 ? 18 : 27;
  const step271 = field <= 1500 ? 30 : field <= 3000 ? 45 : 54;

  while (curr <= targetPlaces) {
    if (curr <= 9) {
      brackets.push({ start: curr, end: curr, count: 1 });
      curr++;
    } else if (curr <= 18) {
      const end = Math.min(targetPlaces, curr + step10_18 - 1);
      brackets.push({ start: curr, end, count: end - curr + 1 });
      curr = end + 1;
    } else if (curr <= 90) {
      const end = Math.min(targetPlaces, curr + step19_90 - 1);
      brackets.push({ start: curr, end, count: end - curr + 1 });
      curr = end + 1;
    } else if (curr <= 270) {
      const end = Math.min(targetPlaces, curr + step91_270 - 1);
      brackets.push({ start: curr, end, count: end - curr + 1 });
      curr = end + 1;
    } else {
      const end = Math.min(targetPlaces, curr + step271 - 1);
      brackets.push({ start: curr, end, count: end - curr + 1 });
      curr = end + 1;
    }
  }
  return brackets;
}

function buildStandardSpotPcts(targetPlaces, field) {
  if (PRESET_PAYOUT_PERCENTAGES[targetPlaces]) {
    return [...PRESET_PAYOUT_PERCENTAGES[targetPlaces]];
  }
  const ftBase = [0.35, 0.22, 0.15, 0.10, 0.07, 0.05, 0.035, 0.025, 0.02];
  const alpha = 1.2;
  const ftCount = Math.min(9, targetPlaces);
  const ftRawWeights = ftBase.slice(0, ftCount).map((w) => Math.pow(w, alpha));
  const ftSum = ftRawWeights.reduce((s, x) => s + x, 0);

  let ftShare = targetPlaces <= 9
    ? 1.0
    : Math.min(0.85, Math.max(0.42, 1.0 - 0.36 * Math.pow(Math.log10(targetPlaces / 9), 0.85)));

  const minCashMult = 1.55;
  const targetMinCashPct = Math.min((minCashMult / field) * 100, (100 / targetPlaces) * 0.65);
  const minOutsideNeeded = targetPlaces > 9 ? (targetPlaces - 9) * targetMinCashPct : 0;
  if (minOutsideNeeded + ftShare * 100 > 98) {
    ftShare = Math.max(0.30, (100 - minOutsideNeeded) / 100);
  }

  const ftPcts = ftRawWeights.map((w) => (w / ftSum) * ftShare * 100);
  const spotPcts = [...ftPcts];

  if (targetPlaces > 9) {
    const p9 = ftPcts[ftPcts.length - 1];
    const targetRem = (1 - ftShare) * 100;
    let low = 0.0;
    let high = 6.0;
    let bestGamma = 1.0;
    for (let iter = 0; iter < 40; iter++) {
      const mid = (low + high) / 2;
      let sumMid = 0;
      for (let r = 10; r <= targetPlaces; r++) {
        sumMid += Math.max(targetMinCashPct, p9 * Math.pow(10 / r, mid));
      }
      if (sumMid > targetRem) low = mid;
      else high = mid;
      bestGamma = mid;
    }
    for (let r = 10; r <= targetPlaces; r++) {
      spotPcts.push(Math.max(targetMinCashPct, p9 * Math.pow(10 / r, bestGamma)));
    }
  }

  const sum = spotPcts.reduce((s, x) => s + x, 0) || 100;
  return spotPcts.map((x) => (x / sum) * 100);
}

function buildTopHeavySpotPcts(targetPlaces) {
  if (targetPlaces <= 1) return [100];
  // Almost all of the prize pool goes to 1st place (~92% for 2 places, ~90% for 3, ~82-87% for deep fields)
  const remTotal = targetPlaces === 2
    ? 8
    : targetPlaces === 3
      ? 10
      : Math.min(22, 6.8 + 2 * Math.log2(targetPlaces));
  const firstPct = 100 - remTotal;
  const tailWeights = [];
  for (let r = 2; r <= targetPlaces; r++) {
    tailWeights.push(Math.pow(1 / (r - 1), 0.8));
  }
  const tailSum = tailWeights.reduce((s, w) => s + w, 0) || 1;
  return [firstPct, ...tailWeights.map((w) => (w / tailSum) * remTotal)];
}

/**
 * Generate a condensed tournament payout structure for a given number of ITM places (or % of field).
 * Continuous linear steepness scale [0..100]:
 * - 0   = Flat / Equal (all paid places receive the same share)
 * - 50  = Standard WSOP-style (retains exact 1-8 presets)
 * - 100 = Winner-Heavy (almost all of the pool goes to 1st place)
 */
export function generatePayoutStructure({
  places,
  percent,
  totalPlayers = 10,
  totalPool = null,
  buyIn = 100,
  steepness = 50,
} = {}) {
  const field = Math.max(1, Math.round(Number(totalPlayers) || 10));
  let targetPlaces;
  if (percent != null && percent !== '') {
    const pct = Math.max(0.1, Math.min(100, Number(percent) || 15));
    targetPlaces = Math.max(1, Math.min(field, Math.round((pct / 100) * field)));
  } else {
    targetPlaces = Math.max(1, Math.min(field, Math.round(Number(places) || 1)));
  }

  if (targetPlaces === 1) {
    return [{ rank: 1, payout: { type: 'percent', value: 100 } }];
  }

  const rawS = Number(steepness);
  const sVal = Math.max(0, Math.min(100, Number.isFinite(rawS) ? rawS : 50));

  // Exact WSOP presets at Standard (50) for 1-8 places
  if (Math.abs(sVal - 50) < 0.001 && PRESET_PAYOUT_PERCENTAGES[targetPlaces]) {
    return PRESET_PAYOUT_PERCENTAGES[targetPlaces].map((val, idx) => ({
      rank: idx + 1,
      payout: { type: 'percent', value: val },
    }));
  }

  const brackets = buildTournamentBrackets(targetPlaces, field);

  // Exact Equal / Flat payouts at 0
  if (sVal === 0) {
    const equalSpotPct = Math.round((100 / targetPlaces) * 100) / 100;
    return brackets.map((b) => ({
      rank: b.start === b.end ? b.start : `${b.start}-${b.end}`,
      payout: {
        type: 'percent',
        value: Math.round(equalSpotPct * b.count * 100) / 100,
      },
    }));
  }

  const flat = Array.from({ length: targetPlaces }, () => 100 / targetPlaces);
  const std = buildStandardSpotPcts(targetPlaces, field);
  const top = buildTopHeavySpotPcts(targetPlaces);

  let spotPcts;
  if (sVal <= 50) {
    const t = sVal / 50;
    spotPcts = flat.map((f, i) => (1 - t) * f + t * std[i]);
  } else {
    const t = (sVal - 50) / 50;
    spotPcts = std.map((m, i) => (1 - t) * m + t * top[i]);
  }

  // Bracket rows: sum individual spot percentages within each bracket
  const rawRows = brackets.map((b) => {
    let sumBracket = 0;
    for (let r = b.start; r <= b.end; r++) {
      sumBracket += spotPcts[r - 1];
    }
    const rankLabel = b.start === b.end ? b.start : `${b.start}-${b.end}`;
    return {
      rank: rankLabel,
      start: b.start,
      end: b.end,
      count: b.count,
      rawPct: sumBracket,
    };
  });

  // For <= 30 paid places, use clean whole integer percentages per spot
  if (targetPlaces <= 30) {
    const perSpot = rawRows.map((r) => Math.max(1, Math.round(r.rawPct / r.count)));

    for (let i = perSpot.length - 2; i >= 0; i--) {
      if (perSpot[i] < perSpot[i + 1]) {
        perSpot[i] = perSpot[i + 1];
      }
    }

    const getSum = () => perSpot.reduce((s, p, idx) => s + p * rawRows[idx].count, 0);
    let diff = 100 - getSum();

    let guard = 0;
    while (diff !== 0 && guard++ < 300) {
      if (diff > 0) {
        let changed = false;
        for (let i = 0; i < perSpot.length && diff > 0; i++) {
          if (rawRows[i].count !== 1) continue;
          const canInc = i === 0 || perSpot[i] + 1 <= perSpot[i - 1];
          if (canInc) {
            perSpot[i] += 1;
            diff -= 1;
            changed = true;
          }
        }
        if (!changed) {
          perSpot[0] += diff;
          diff = 0;
        }
      } else {
        let reduced = false;
        for (let i = perSpot.length - 1; i >= 0; i--) {
          const nextFloor = i + 1 < perSpot.length ? perSpot[i + 1] : 1;
          const cnt = rawRows[i].count;
          const keepsFirstStrictlyHigher = !(i === 0 && perSpot.length > 1 && perSpot[0] - 1 <= perSpot[1]);
          if (perSpot[i] > 1 && perSpot[i] - 1 >= nextFloor && cnt <= -diff && keepsFirstStrictlyHigher) {
            perSpot[i] -= 1;
            diff += cnt;
            reduced = true;
            break;
          }
        }
        if (!reduced) {
          for (let i = perSpot.length - 1; i >= 0; i--) {
            const nextFloor = i + 1 < perSpot.length ? perSpot[i + 1] : 1;
            if (perSpot[i] > 1 && perSpot[i] - 1 >= nextFloor) {
              perSpot[i] -= 1;
              diff += rawRows[i].count;
              reduced = true;
              break;
            }
          }
        }
        if (!reduced) {
          perSpot[0] = Math.max(1, perSpot[0] + diff);
          diff = 0;
        }
      }
    }

    return rawRows.map((r, idx) => ({
      rank: r.rank,
      payout: {
        type: 'percent',
        value: perSpot[idx] * r.count,
      },
    }));
  }

  // Deep fields (> 30 ITM spots): 2 decimal places so min-cash < 1% works accurately
  const perSpot = rawRows.map((r) => Math.max(0.01, Math.round((r.rawPct / r.count) * 100) / 100));
  for (let i = perSpot.length - 2; i >= 0; i--) {
    if (perSpot[i] < perSpot[i + 1]) {
      perSpot[i] = perSpot[i + 1];
    }
  }

  const rows = rawRows.map((r, idx) => ({
    rank: r.rank,
    payout: {
      type: 'percent',
      value: Math.round(perSpot[idx] * r.count * 100) / 100,
    },
  }));

  const sum = Math.round(rows.reduce((s, r) => s + r.payout.value, 0) * 100) / 100;
  const diff = Math.round((100 - sum) * 100) / 100;
  if (diff !== 0) {
    rows[0].payout.value = Math.max(0.01, Math.round((rows[0].payout.value + diff) * 100) / 100);
  }

  return rows;
}

export function getOrdinalSuffix(i) {
  const j = i % 10,
    k = i % 100;
  if (j === 1 && k !== 11) return 'st';
  if (j === 2 && k !== 12) return 'nd';
  if (j === 3 && k !== 13) return 'rd';
  return 'th';
}

/**
 * Parse rank specification
 * @returns {{ start: number, end: number, isPercent: boolean, count: number }}
 */
export function parseRankSpec(rankSpec, totalPlayers, currentAssignedMaxRank) {
  const total = Math.max(1, totalPlayers);

  // If object { type: 'percent', value: 2 } or { type: 'range', start: 3, end: 5 }
  if (typeof rankSpec === 'object' && rankSpec !== null) {
    if (rankSpec.type === 'percent' || rankSpec.percent != null) {
      const pct = parseFloat(rankSpec.value ?? rankSpec.percent);
      const count = Math.max(1, Math.round((pct / 100) * total));
      const start = currentAssignedMaxRank + 1;
      const end = Math.min(total, start + count - 1);
      return { start, end, isPercent: true, count: Math.max(1, end - start + 1) };
    }
    if (rankSpec.start != null) {
      const start = parseInt(rankSpec.start, 10);
      const end = rankSpec.end != null ? parseInt(rankSpec.end, 10) : start;
      return { start, end, isPercent: false, count: Math.max(1, end - start + 1) };
    }
  }

  // If number
  if (typeof rankSpec === 'number') {
    return { start: rankSpec, end: rankSpec, isPercent: false, count: 1 };
  }

  const str = String(rankSpec).trim().toLowerCase();

  // Range syntax "3-5" or "3 to 5"
  if (str.includes('-') || str.includes('to')) {
    const parts = str.split(/-|to/).map((s) => parseInt(s.trim(), 10));
    if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      const start = Math.min(parts[0], parts[1]);
      const end = Math.max(parts[0], parts[1]);
      return { start, end, isPercent: false, count: Math.max(1, end - start + 1) };
    }
  }

  // Percentage syntax "next 2% of field", "top 10%", "2%"
  const matchPct = str.match(/(\d+(?:\.\d+)?)\s*%/);
  if (matchPct) {
    const pct = parseFloat(matchPct[1]);
    const count = Math.max(1, Math.round((pct / 100) * total));
    const start = currentAssignedMaxRank + 1;
    const end = Math.min(total, start + count - 1);
    return { start, end, isPercent: true, count: Math.max(1, end - start + 1) };
  }

  // Single number string "1", "2"
  const single = parseInt(str, 10);
  if (!isNaN(single)) {
    return { start: single, end: single, isPercent: false, count: 1 };
  }

  // Fallback next place
  const start = currentAssignedMaxRank + 1;
  return { start, end: start, isPercent: false, count: 1 };
}

/**
 * Parse payout specification
 * @returns {{ type: 'percent' | 'fixed', value: number }}
 */
function parsePayoutSpec(payoutSpec) {
  if (typeof payoutSpec === 'object' && payoutSpec !== null) {
    if (payoutSpec.type === 'fixed' || payoutSpec.amount != null) {
      return { type: 'fixed', value: Number(payoutSpec.value ?? payoutSpec.amount) || 0 };
    }
    return { type: 'percent', value: Number(payoutSpec.value ?? payoutSpec.percent) || 0 };
  }

  if (typeof payoutSpec === 'number') {
    return { type: 'percent', value: payoutSpec };
  }

  const str = String(payoutSpec).trim();
  if (str.includes('%')) {
    return { type: 'percent', value: parseFloat(str.replace('%', '')) || 0 };
  }
  if (str.startsWith('$') || str.endsWith('$')) {
    return { type: 'fixed', value: parseFloat(str.replace(/\$/g, '')) || 0 };
  }

  const num = parseFloat(str);
  if (!isNaN(num)) {
    return num <= 100 ? { type: 'percent', value: num } : { type: 'fixed', value: num };
  }
  return { type: 'percent', value: 0 };
}

/**
 * Main Tournament Payout Logic Function
 *
 * @param {Object} options
 * @param {number} options.totalPlayers
 * @param {number} options.buyIn
 * @param {number} [options.totalPool]
 * @param {Array} [options.payoutConfig]
 * @param {number} [options.tablesCount=1]
 * @param {boolean} [options.splitSimultaneousTies=false]
 * @returns {Array<{ place: number, label: string, percent: number, amount: number, isBracket?: boolean, bracketLabel?: string, bracketTotalPercent?: number, bracketTotalAmount?: number }>}
 */
/** Format a prize amount with 2 decimal places when fractional, or clean whole units otherwise. */
export function formatPrizeAmount(val) {
  const num = Number(val) || 0;
  const rounded = Math.round(num * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 0.005) {
    return Math.round(rounded).toLocaleString();
  }
  return rounded.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function calculateTournamentPayouts({
  totalPlayers = 10,
  buyIn = 100,
  totalPool = null,
  payoutConfig = null,
  tablesCount = 1,
  splitSimultaneousTies = false,
} = {}) {
  const players = Math.max(1, Number(totalPlayers) || 1);
  const bi = Math.max(0, Number(buyIn) || 0);
  const pool = totalPool != null ? Math.max(0, Number(totalPool) || 0) : players * bi;

  const rawConfig =
    Array.isArray(payoutConfig) && payoutConfig.length > 0
      ? payoutConfig
      : getDefaultPayoutConfig(tablesCount);

  let currentMaxRank = 0;
  const individualRanks = [];

  rawConfig.forEach((item, ruleIdx) => {
    const rankInfo = parseRankSpec(item.rank, players, currentMaxRank);
    const payoutInfo = parsePayoutSpec(item.payout);

    currentMaxRank = Math.max(currentMaxRank, rankInfo.end);

    const isRankPercent = rankInfo.isPercent;
    const isPayoutPercent = payoutInfo.type === 'percent';
    const numPlayersInBracket = rankInfo.count;
    const isRange = rankInfo.start !== rankInfo.end;
    const bracketLabel = isRange
      ? `${rankInfo.start}-${rankInfo.end}`
      : `${rankInfo.start}${getOrdinalSuffix(rankInfo.start)}`;

    if (isRankPercent && isPayoutPercent) {
      // Allocate that percentage chunk of the total prize pool to the entire bracket and divide it evenly
      const bracketTotalCash = (pool * payoutInfo.value) / 100;
      const perPlayerCash = bracketTotalCash / numPlayersInBracket;
      const perPlayerPct = payoutInfo.value / numPlayersInBracket;

      for (let p = rankInfo.start; p <= rankInfo.end; p++) {
        individualRanks.push({
          ruleId: ruleIdx,
          place: p,
          label: `${p}${getOrdinalSuffix(p)}`,
          isBracket: isRange,
          bracketLabel,
          bracketStart: rankInfo.start,
          bracketEnd: rankInfo.end,
          percent: perPlayerPct,
          rawAmount: perPlayerCash,
          amount: Math.round(perPlayerCash),
          bracketTotalPercent: payoutInfo.value,
          bracketTotalAmount: Math.round(bracketTotalCash),
          payoutType: payoutInfo.type,
        });
      }
    } else {
      // Range or single place with fixed or percent
      const bracketTotalCash =
        payoutInfo.type === 'fixed'
          ? payoutInfo.value
          : (pool * payoutInfo.value) / 100;

      const perPlayerCash = isRange
        ? bracketTotalCash / numPlayersInBracket
        : bracketTotalCash;
      const perPlayerPct =
        payoutInfo.type === 'percent'
          ? isRange
            ? payoutInfo.value / numPlayersInBracket
            : payoutInfo.value
          : pool > 0
          ? (perPlayerCash / pool) * 100
          : 0;
      const totalPct =
        payoutInfo.type === 'percent'
          ? payoutInfo.value
          : pool > 0
          ? (bracketTotalCash / pool) * 100
          : 0;

      for (let p = rankInfo.start; p <= rankInfo.end; p++) {
        individualRanks.push({
          ruleId: ruleIdx,
          place: p,
          label: `${p}${getOrdinalSuffix(p)}`,
          isBracket: isRange,
          bracketLabel,
          bracketStart: rankInfo.start,
          bracketEnd: rankInfo.end,
          percent: perPlayerPct,
          rawAmount: perPlayerCash,
          amount: Math.round(perPlayerCash),
          bracketTotalPercent: totalPct,
          bracketTotalAmount: Math.round(bracketTotalCash),
          payoutType: payoutInfo.type,
        });
      }
    }
  });

  individualRanks.sort((a, b) => a.place - b.place);

  const poolCents = Math.round(pool * 100);
  const poolRounded = poolCents / 100;
  const poolInt = Math.round(pool);
  const allPercent = individualRanks.length > 0 && individualRanks.every((r) => r.payoutType === 'percent');
  const totalPctConfigured = individualRanks.reduce((s, r) => s + (Number(r.percent) || 0), 0);
  const coversFullPool = Math.abs(totalPctConfigured - 100) <= 1.5;
  const useCents = poolRounded > 0 && individualRanks.length > 0 && (
    Math.abs(poolRounded - Math.round(poolRounded)) >= 0.005
    || poolRounded < individualRanks.length * 3
    || poolRounded < 15
  );
  const roundMoney = (v) => (useCents ? Math.round((Number(v) || 0) * 100) / 100 : Math.round(Number(v) || 0));

  if (useCents) {
    // Group by ruleId so multi-spot brackets stay identical per player
    const groups = [];
    const byRule = new Map();
    individualRanks.forEach((r) => {
      if (!byRule.has(r.ruleId)) {
        const g = { ruleId: r.ruleId, ranks: [], rawAmount: r.rawAmount };
        byRule.set(r.ruleId, g);
        groups.push(g);
      }
      byRule.get(r.ruleId).ranks.push(r);
    });

    const isEqualSplit = groups.length > 1
      && (Math.max(...groups.map((g) => g.rawAmount)) - Math.min(...groups.map((g) => g.rawAmount))) < 0.01;

    if (allPercent && coversFullPool && isEqualSplit) {
      const totalSpots = individualRanks.length;
      const baseCents = Math.floor(poolCents / totalSpots);
      let rem = poolCents - baseCents * totalSpots;
      individualRanks.forEach((r) => {
        const extra = rem > 0 ? 1 : 0;
        if (rem > 0) rem -= 1;
        r.amount = (baseCents + extra) / 100;
      });
      groups.forEach((g) => {
        const total = Math.round(g.ranks.reduce((s, r) => s + Math.round(r.amount * 100), 0)) / 100;
        g.ranks.forEach((r) => { r.bracketTotalAmount = total; });
      });
    } else if (allPercent && coversFullPool && groups.length >= 2) {
      // Round per-player amounts to nearest cent (using nickels/dimes when clean? keep exact cents summing cleanly)
      const centsPerPlayer = groups.map((g) => Math.max(0, Math.round(g.rawAmount * 100)));
      for (let i = centsPerPlayer.length - 2; i >= 0; i--) {
        if (centsPerPlayer[i] < centsPerPlayer[i + 1]) centsPerPlayer[i] = centsPerPlayer[i + 1];
      }
      const sumCents = () => centsPerPlayer.reduce((s, c, i) => s + c * groups[i].ranks.length, 0);
      let diff = poolCents - sumCents();
      if (diff !== 0) {
        if (groups[0].ranks.length === 1) {
          centsPerPlayer[0] = Math.max(0, centsPerPlayer[0] + diff);
        } else {
          // Distribute cent remainder across individual spots from top down
          let rem = diff;
          individualRanks.forEach((r) => { r.amount = Math.round(r.rawAmount * 100) / 100; });
          let idx = 0;
          while (rem !== 0 && idx < 500) {
            const target = individualRanks[idx % individualRanks.length];
            const step = rem > 0 ? 1 : -1;
            const cur = Math.round(target.amount * 100);
            if (cur + step >= 0) {
              target.amount = (cur + step) / 100;
              rem -= step;
            }
            idx += 1;
          }
          groups.forEach((g) => {
            const total = Math.round(g.ranks.reduce((s, r) => s + Math.round(r.amount * 100), 0)) / 100;
            g.ranks.forEach((r) => { r.bracketTotalAmount = total; });
          });
          individualRanks.forEach((r) => {
            r.amount = roundMoney(r.amount);
            if (r.bracketTotalAmount != null) r.bracketTotalAmount = roundMoney(r.bracketTotalAmount);
            delete r.rawAmount;
            delete r.payoutType;
          });
          return individualRanks;
        }
      }
      groups.forEach((g, idx) => {
        const amt = centsPerPlayer[idx] / 100;
        const total = (centsPerPlayer[idx] * g.ranks.length) / 100;
        g.ranks.forEach((r) => {
          r.amount = amt;
          r.bracketTotalAmount = total;
        });
      });
    } else {
      individualRanks.forEach((r) => {
        r.amount = roundMoney(r.rawAmount);
        if (r.bracketTotalAmount != null) r.bracketTotalAmount = roundMoney(r.bracketTotalAmount);
      });
    }

    individualRanks.forEach((r) => {
      r.amount = roundMoney(r.amount);
      if (r.bracketTotalAmount != null) r.bracketTotalAmount = roundMoney(r.bracketTotalAmount);
      delete r.rawAmount;
      delete r.payoutType;
    });
    const totalAllocatedCents = individualRanks.reduce((s, r) => s + Math.round(r.amount * 100), 0);
    const diffCents = poolCents - totalAllocatedCents;
    if (allPercent && coversFullPool && Math.abs(diffCents) > 0 && Math.abs(diffCents) <= Math.max(50, poolCents * 0.02)) {
      individualRanks[0].amount = Math.max(0, Math.round(individualRanks[0].amount * 100 + diffCents)) / 100;
      if (individualRanks[0].bracketTotalAmount != null) {
        individualRanks[0].bracketTotalAmount = Math.max(0, Math.round(individualRanks[0].bracketTotalAmount * 100 + diffCents)) / 100;
      }
    }
  } else if (poolInt > 0 && individualRanks.length > 0) {
    // Group by ruleId so multi-spot brackets stay identical per player
    const groups = [];
    const byRule = new Map();
    individualRanks.forEach((r) => {
      if (!byRule.has(r.ruleId)) {
        const g = { ruleId: r.ruleId, ranks: [], rawAmount: r.rawAmount };
        byRule.set(r.ruleId, g);
        groups.push(g);
      }
      byRule.get(r.ruleId).ranks.push(r);
    });

    const isEqualSplit = groups.length > 1
      && (Math.max(...groups.map((g) => g.rawAmount)) - Math.min(...groups.map((g) => g.rawAmount))) < 0.05;

    if (allPercent && coversFullPool && isEqualSplit) {
      // Equal payouts across N spots: keep as whole units, spreading any +-1 remainder evenly from 1st down
      const totalSpots = individualRanks.length;
      const baseUnit = Math.floor(poolInt / totalSpots);
      let rem = poolInt - baseUnit * totalSpots;
      individualRanks.forEach((r) => {
        const extra = rem > 0 ? 1 : 0;
        if (rem > 0) rem -= 1;
        r.amount = baseUnit + extra;
      });
      groups.forEach((g) => {
        const total = g.ranks.reduce((s, r) => s + r.amount, 0);
        g.ranks.forEach((r) => { r.bracketTotalAmount = total; });
      });
    } else if (allPercent && coversFullPool && groups.length >= 2) {
      const minRaw = Math.min(...groups.map((g) => g.rawAmount));
      const allExactTens = poolInt % 10 === 0
        && groups.every((g) => Math.abs(g.rawAmount - Math.round(g.rawAmount / 10) * 10) < 0.01);
      let step = 1;
      for (const candidate of [100, 50, 25, 10, 5]) {
        if (allExactTens && candidate === 25) continue;
        if (poolInt % candidate === 0 && minRaw >= candidate * 10) {
          step = candidate;
          break;
        }
      }
      // Allow step=5 when minRaw >= 25 unless already exact multiples of 10
      if (step === 1 && !allExactTens && poolInt % 5 === 0 && minRaw >= 25) step = 5;
      if (step === 1 && allExactTens) step = 10;

      if (step > 1) {
        const perPlayer = groups.map((g) => Math.max(step, Math.round(g.rawAmount / step) * step));
        for (let i = perPlayer.length - 2; i >= 0; i--) {
          if (perPlayer[i] < perPlayer[i + 1]) perPlayer[i] = perPlayer[i + 1];
        }
        const sumGroups = () => perPlayer.reduce((s, amt, i) => s + amt * groups[i].ranks.length, 0);
        let diff = poolInt - sumGroups();
        let guard = 0;
        while (diff !== 0 && guard++ < 300) {
          if (diff > 0) {
            let changed = false;
            for (let i = 0; i < perPlayer.length && diff >= step; i++) {
              if (groups[i].ranks.length !== 1) continue;
              if (i === 0 || perPlayer[i] + step <= perPlayer[i - 1]) {
                perPlayer[i] += step;
                diff -= step;
                changed = true;
                break;
              }
            }
            if (!changed) {
              perPlayer[0] += diff;
              diff = 0;
            }
          } else {
            let changed = false;
            for (let i = perPlayer.length - 1; i >= 0; i--) {
              const cnt = groups[i].ranks.length;
              const nextFloor = i + 1 < perPlayer.length ? perPlayer[i + 1] : step;
              const keepsFirstTop = !(i === 0 && perPlayer.length > 1 && perPlayer[0] - step < perPlayer[1]);
              if (perPlayer[i] - step >= nextFloor && cnt * step <= -diff && keepsFirstTop) {
                perPlayer[i] -= step;
                diff += cnt * step;
                changed = true;
                break;
              }
            }
            if (!changed) {
              for (let i = perPlayer.length - 1; i >= 0; i--) {
                const nextFloor = i + 1 < perPlayer.length ? perPlayer[i + 1] : step;
                if (perPlayer[i] - step >= nextFloor) {
                  perPlayer[i] -= step;
                  diff += groups[i].ranks.length * step;
                  changed = true;
                  break;
                }
              }
            }
            if (!changed) {
              perPlayer[0] = Math.max(1, perPlayer[0] + diff);
              diff = 0;
            }
          }
        }
        groups.forEach((g, idx) => {
          const amt = Math.round(perPlayer[idx]);
          const bracketTotal = amt * g.ranks.length;
          g.ranks.forEach((r) => {
            r.amount = amt;
            r.bracketTotalAmount = bracketTotal;
          });
        });
      }
    }

    // Final safety guarantee: whole integer units and exact pool match if rounding left small drift
    individualRanks.forEach((r) => {
      r.amount = Math.round(r.amount);
      if (r.bracketTotalAmount != null) r.bracketTotalAmount = Math.round(r.bracketTotalAmount);
      delete r.rawAmount;
      delete r.payoutType;
    });
    const totalAllocated = individualRanks.reduce((s, r) => s + r.amount, 0);
    const diff = poolInt - totalAllocated;
    if (allPercent && coversFullPool && Math.abs(diff) > 0 && Math.abs(diff) <= Math.max(50, poolInt * 0.02)) {
      individualRanks[0].amount = Math.max(0, Math.round(individualRanks[0].amount + diff));
      if (individualRanks[0].bracketTotalAmount != null) {
        individualRanks[0].bracketTotalAmount = Math.max(0, Math.round(individualRanks[0].bracketTotalAmount + diff));
      }
    }
  } else {
    individualRanks.forEach((r) => {
      r.amount = Math.round(r.amount);
      if (r.bracketTotalAmount != null) r.bracketTotalAmount = Math.round(r.bracketTotalAmount);
      delete r.rawAmount;
      delete r.payoutType;
    });
  }

  return individualRanks;
}

/**
 * Consolidate Payout Ladder for Clean Display (Avoids repeating "4-7" 4 times)
 *
 * Transforms individual place rows into consolidated display items:
 * - Single places: { label: "1st", percent: 45, amount: 765, isBracket: false, start: 1, end: 1 }
 * - Range brackets: { label: "4-7th", percent: 12, amount: 204, perPlayerAmount: 51, isBracket: true, start: 4, end: 7 }
 */
export function getConsolidatedPayoutLadder(payouts = []) {
  if (!payouts.length) return [];

  const consolidated = [];
  const visitedRuleIds = new Set();

  payouts.forEach((p) => {
    if (p.isBracket) {
      const key = `${p.bracketStart}-${p.bracketEnd}`;
      if (!visitedRuleIds.has(key)) {
        visitedRuleIds.add(key);
        consolidated.push({
          label: `${p.bracketStart}-${p.bracketEnd}${getOrdinalSuffix(p.bracketEnd)}`,
          shortLabel: `${p.bracketStart}-${p.bracketEnd}`,
          isBracket: true,
          places: Array.from(
            { length: p.bracketEnd - p.bracketStart + 1 },
            (_, i) => p.bracketStart + i
          ),
          startPlace: p.bracketStart,
          endPlace: p.bracketEnd,
          percent: p.bracketTotalPercent,
          totalAmount: p.bracketTotalAmount,
          perPlayerAmount: p.amount,
          perPlayerPercent: p.percent,
        });
      }
    } else {
      consolidated.push({
        label: p.label || `${p.place}${getOrdinalSuffix(p.place)}`,
        shortLabel: `${p.place}`,
        isBracket: false,
        places: [p.place],
        startPlace: p.place,
        endPlace: p.place,
        percent: p.percent,
        totalAmount: p.amount,
        perPlayerAmount: p.amount,
        perPlayerPercent: p.percent,
      });
    }
  });

  return consolidated;
}

/**
 * Handle Simultaneous Eliminations Tie-Breaking
 */
export function resolveSimultaneousEliminations({
  eliminatedPlayers = [],
  finishPlacesStart,
  payouts = [],
  splitTies = false,
}) {
  if (!eliminatedPlayers.length) return [];

  const count = eliminatedPlayers.length;
  const places = Array.from({ length: count }, (_, i) => finishPlacesStart + i);
  const useCents = payouts.some((p) => p && Math.abs((Number(p.amount) || 0) - Math.round(Number(p.amount) || 0)) >= 0.005);
  const roundSplit = (val) => (useCents ? Math.round(val * 100) / 100 : Math.round(val));

  if (splitTies) {
    const pooledCash = places.reduce((sum, place) => {
      const p = payouts.find((item) => item.place === place);
      return sum + (p ? p.amount : 0);
    }, 0);
    const splitAmount = roundSplit(pooledCash / count);
    const placeRangeLabel =
      count > 1 ? `T-${places[0]}${getOrdinalSuffix(places[0])}` : `${places[0]}${getOrdinalSuffix(places[0])}`;

    return eliminatedPlayers.map((player) => ({
      ...player,
      place: places[0],
      finishPlaces: places,
      placeLabel: placeRangeLabel,
      payout: splitAmount,
      tied: count > 1,
    }));
  }

  const sorted = [...eliminatedPlayers].sort(
    (a, b) => (Number(b.stackAtElimination) || 0) - (Number(a.stackAtElimination) || 0)
  );

  const results = [];
  let i = 0;
  while (i < sorted.length) {
    const stackVal = Number(sorted[i].stackAtElimination) || 0;
    let j = i + 1;
    while (j < sorted.length && (Number(sorted[j].stackAtElimination) || 0) === stackVal) {
      j++;
    }
    const groupSize = j - i;
    const groupPlaces = places.slice(i, j);
    const assignedPlace = groupPlaces[0];
    const pooledCash = groupPlaces.reduce((sum, place) => {
      const p = payouts.find((item) => item.place === place);
      return sum + (p ? p.amount : 0);
    }, 0);
    const perPlayerCash = roundSplit(pooledCash / groupSize);
    const placeLabel =
      groupSize > 1
        ? `T-${assignedPlace}${getOrdinalSuffix(assignedPlace)}`
        : `${assignedPlace}${getOrdinalSuffix(assignedPlace)}`;

    for (let k = i; k < j; k++) {
      results.push({
        ...sorted[k],
        place: assignedPlace,
        finishPlaces: groupPlaces,
        placeLabel,
        payout: perPlayerCash,
        tied: groupSize > 1,
      });
    }
    i = j;
  }

  return results;
}
