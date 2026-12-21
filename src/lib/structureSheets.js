// Tournament structure sheets. Columns are keyed by the smallest chip in play
// (Base 1 / 5 / 25 / 100 / 500), exactly as printed on the standard sheets.
// `levels` are [smallBlind, bigBlind] pairs.
// `breaks[i]` follows level (i+1)*4 for BBA / No Ante schedules.
// `traditionalBreaks[i]` follows level (i+1)*4 for Traditional Ante schedules
// so no chip needed for an upcoming SB, BB, or traditional ante is colored up early.
export const STARTING_STACK_BB = { balanced: 100, turbo: 100, deep: 200 };

const BALANCED_TRADITIONAL_ANTES = {
  1: [0, 0, 0, 1, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 40],
  5: [0, 0, 0, 5, 5, 10, 15, 20, 25, 25, 50, 50, 75, 100, 150, 200],
  25: [0, 0, 0, 25, 25, 50, 75, 100, 100, 125, 150, 200, 300, 400, 600, 800],
  100: [0, 0, 0, 100, 100, 100, 200, 200, 300, 500, 600, 700, 1000, 1500, 2000, 3000],
  500: [0, 0, 0, 0, 500, 500, 1000, 1000, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 15000],
};

// Explicit traditional ante overrides (1-based level numbers) for levels not
// identical to Balanced or explicitly overridden.
const TURBO_ANTE_OVERRIDES = {
  25: { 10: 250 },
  500: { 8: 1500 },
};

const DEEP_ANTE_OVERRIDES = {
  1: { 6: 1, 7: 2, 17: 25, 20: 50 },
  5: { 6: 5, 7: 10, 11: 25, 17: 125, 18: 150, 20: 300 },
  25: { 5: 25, 8: 50, 17: 500, 20: 1000 },
  100: { 9: 200, 11: 400, 12: 500, 13: 600, 14: 800, 16: 1200, 17: 1600, 19: 2500 },
  500: { 5: 500, 10: 1500, 12: 2500, 19: 12000 },
};

function propagateBalancedAntes(balancedSheet, targetSheet, overrides = {}) {
  const result = {};
  for (const baseKey of Object.keys(targetSheet)) {
    const bCol = balancedSheet[baseKey];
    const tCol = targetSheet[baseKey];
    const colOverrides = overrides[baseKey] || {};
    const byBlinds = new Map();
    if (bCol) {
      bCol.levels.forEach(([sb, bb], i) => {
        byBlinds.set(`${sb}/${bb}`, bCol.antes?.[i] ?? null);
      });
    }
    result[baseKey] = {
      ...tCol,
      antes: tCol.levels.map(([sb, bb], i) => {
        const levelNum = i + 1;
        if (Object.prototype.hasOwnProperty.call(colOverrides, levelNum)) {
          return colOverrides[levelNum];
        }
        return byBlinds.has(`${sb}/${bb}`) ? byBlinds.get(`${sb}/${bb}`) : null;
      }),
    };
  }
  return result;
}

const BALANCED_SHEETS = {
  1: {
    levels: [[1, 2], [2, 4], [3, 6], [4, 8], [5, 10], [10, 20], [15, 30], [20, 40], [25, 50], [30, 60], [40, 80], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400]],
    antes: BALANCED_TRADITIONAL_ANTES[1],
    breaks: [1, null, 5],
    traditionalBreaks: [null, null, 1],
  },
  5: {
    levels: [[5, 10], [10, 20], [15, 30], [20, 40], [25, 50], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400], [250, 500], [300, 600], [400, 800], [500, 1000], [700, 1400], [1000, 2000]],
    antes: BALANCED_TRADITIONAL_ANTES[5],
    breaks: [5, null, 25],
    traditionalBreaks: [null, 5, null],
  },
  25: {
    levels: [[25, 50], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400], [300, 600], [400, 800], [500, 1000], [600, 1200], [800, 1600], [1000, 2000], [1500, 3000], [2000, 4000], [3000, 6000], [4000, 8000]],
    antes: BALANCED_TRADITIONAL_ANTES[25],
    breaks: [null, 25, 100],
    traditionalBreaks: [null, null, 25],
  },
  100: {
    levels: [[100, 200], [200, 400], [300, 600], [400, 800], [500, 1000], [600, 1200], [800, 1600], [1000, 2000], [1500, 3000], [2000, 4000], [2500, 5000], [3000, 6000], [5000, 10000], [7000, 14000], [10000, 20000], [15000, 30000]],
    antes: BALANCED_TRADITIONAL_ANTES[100],
    breaks: [null, 100, 500],
    traditionalBreaks: [null, null, 100],
  },
  500: {
    levels: [[500, 1000], [1000, 2000], [1500, 3000], [2000, 4000], [3000, 6000], [4000, 8000], [5000, 10000], [6000, 12000], [10000, 20000], [15000, 30000], [20000, 40000], [25000, 50000], [30000, 60000], [40000, 80000], [50000, 100000], [75000, 150000]],
    antes: BALANCED_TRADITIONAL_ANTES[500],
    breaks: [500, 1000, null],
    traditionalBreaks: [null, 500, null],
  },
};

const RAW_TURBO_SHEETS = {
  1: {
    levels: [[1, 2], [2, 4], [3, 6], [4, 8], [5, 10], [10, 20], [15, 30], [20, 40], [30, 60], [50, 100], [100, 200], [200, 400]],
    breaks: [1, null],
    traditionalBreaks: [null, null],
  },
  5: {
    levels: [[5, 10], [10, 20], [15, 30], [20, 40], [25, 50], [50, 100], [75, 150], [100, 200], [200, 400], [300, 600], [500, 1000], [1000, 2000]],
    breaks: [5, 25],
    traditionalBreaks: [null, 5],
  },
  25: {
    levels: [[25, 50], [50, 100], [75, 150], [100, 200], [200, 400], [300, 600], [400, 800], [500, 1000], [800, 1600], [1200, 2400], [2000, 4000], [4000, 8000]],
    breaks: [25, null],
    traditionalBreaks: [null, null],
  },
  100: {
    levels: [[100, 200], [200, 400], [300, 600], [400, 800], [500, 1000], [600, 1200], [800, 1600], [1000, 2000], [1500, 3000], [2500, 5000], [5000, 10000], [10000, 20000]],
    breaks: [null, 100],
    traditionalBreaks: [null, null],
  },
  500: {
    levels: [[500, 1000], [1000, 2000], [1500, 3000], [2000, 4000], [3000, 6000], [4000, 8000], [5000, 10000], [8000, 16000], [10000, 20000], [15000, 30000], [25000, 50000], [50000, 100000]],
    breaks: [500, 1000],
    traditionalBreaks: [null, 500],
  },
};

const RAW_DEEP_SHEETS = {
  1: {
    levels: [[1, 2], [2, 4], [3, 6], [4, 8], [5, 10], [6, 12], [8, 16], [10, 20], [15, 30], [20, 40], [25, 50], [30, 60], [40, 80], [50, 100], [75, 150], [100, 200], [125, 250], [150, 300], [200, 400], [250, 500]],
    breaks: [null, 1, null, 5],
    traditionalBreaks: [null, null, null, 1],
  },
  5: {
    levels: [[5, 10], [10, 20], [15, 30], [20, 40], [25, 50], [30, 60], [40, 80], [50, 100], [75, 150], [100, 200], [125, 250], [150, 300], [200, 400], [300, 600], [400, 800], [500, 1000], [600, 1200], [800, 1600], [1000, 2000], [1500, 3000]],
    breaks: [null, 5, 25, null],
    traditionalBreaks: [null, null, 5, null],
  },
  25: {
    levels: [[25, 50], [50, 100], [75, 150], [100, 200], [125, 250], [150, 300], [200, 400], [250, 500], [300, 600], [400, 800], [500, 1000], [600, 1200], [800, 1600], [1000, 2000], [1500, 3000], [2000, 4000], [2500, 5000], [3000, 6000], [4000, 8000], [5000, 10000]],
    breaks: [null, null, 25, 100],
    traditionalBreaks: [null, null, null, 25],
  },
  100: {
    levels: [[100, 200], [200, 400], [300, 600], [400, 800], [500, 1000], [600, 1200], [800, 1600], [1000, 2000], [1200, 2400], [1500, 3000], [2000, 4000], [2500, 5000], [3000, 6000], [4000, 8000], [5000, 10000], [6000, 12000], [8000, 16000], [10000, 20000], [12000, 24000], [15000, 30000]],
    breaks: [null, null, 100, 500],
    traditionalBreaks: [null, null, null, null],
  },
  500: {
    levels: [[500, 1000], [1000, 2000], [1500, 3000], [2000, 4000], [2500, 5000], [3000, 6000], [4000, 8000], [5000, 10000], [6000, 12000], [8000, 16000], [10000, 20000], [12000, 24000], [15000, 30000], [20000, 40000], [25000, 50000], [30000, 60000], [40000, 80000], [50000, 100000], [60000, 120000], [75000, 150000]],
    breaks: [null, 500, 1000, null],
    traditionalBreaks: [null, null, 500, null],
  },
};

export const STRUCTURE_SHEETS = {
  balanced: BALANCED_SHEETS,
  turbo: propagateBalancedAntes(BALANCED_SHEETS, RAW_TURBO_SHEETS, TURBO_ANTE_OVERRIDES),
  deep: propagateBalancedAntes(BALANCED_SHEETS, RAW_DEEP_SHEETS, DEEP_ANTE_OVERRIDES),
};
