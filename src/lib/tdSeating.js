/**
 * Pure seating assignment & table balancing helpers for Tournament Director.
 *
 * `assignments` is a map: { [String(playerId)]: { table: number, seat: number } }
 * kept separate from `players` so existing saved tournaments stay fully compatible.
 */

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getActivePlayers(players = []) {
  return (Array.isArray(players) ? players : []).filter(
    (p) => p && !p.eliminated && p.status !== 'eliminated'
  );
}

export function sanitizeSeatsPerTable(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 9;
  return Math.max(2, Math.min(10, n));
}

export function computeOptimalTableCount(activeCount, seatsPerTable = 9) {
  const s = sanitizeSeatsPerTable(seatsPerTable);
  return Math.max(1, Math.ceil(Math.max(0, activeCount) / s));
}

function getOpenSeatsForTable(tableNum, activeIds, assignments, seatsPerTable) {
  const taken = new Set();
  for (const id of activeIds) {
    const pos = assignments[id];
    if (pos && pos.table === tableNum) taken.add(pos.seat);
  }
  const open = [];
  for (let seat = 1; seat <= seatsPerTable; seat++) {
    if (!taken.has(seat)) open.push(seat);
  }
  return open;
}

function pruneAndNormalizeAssignments(players, rawAssignments = {}) {
  const active = getActivePlayers(players);
  const activeIds = new Set(active.map((p) => String(p.id)));
  const cleaned = {};
  const occupied = new Set();

  for (const p of active) {
    const key = String(p.id);
    const pos = rawAssignments?.[key];
    if (!pos) continue;
    const table = Math.max(1, Math.round(Number(pos.table) || 0));
    const seat = Math.max(1, Math.round(Number(pos.seat) || 0));
    if (!table || !seat) continue;
    const slotKey = `${table}:${seat}`;
    if (occupied.has(slotKey)) continue;
    occupied.add(slotKey);
    cleaned[key] = { table, seat };
  }

  // Filter strictly to active players
  for (const k of Object.keys(cleaned)) {
    if (!activeIds.has(k)) delete cleaned[k];
  }
  return cleaned;
}

export function buildTablesView(players = [], rawAssignments = {}, seatsPerTable = 9) {
  const maxSeats = sanitizeSeatsPerTable(seatsPerTable);
  const active = getActivePlayers(players);
  const assignments = pruneAndNormalizeAssignments(players, rawAssignments);

  const byTable = new Map();
  const unseated = [];

  for (const p of active) {
    const key = String(p.id);
    const pos = assignments[key];
    if (!pos) {
      unseated.push(p);
      continue;
    }
    if (!byTable.has(pos.table)) byTable.set(pos.table, []);
    byTable.get(pos.table).push({
      player: p,
      id: key,
      name: p.name || `Player ${p.id}`,
      table: pos.table,
      seat: pos.seat,
    });
  }

  const tableNumbers = [...byTable.keys()].sort((a, b) => a - b);
  const tables = tableNumbers.map((tableNumber) => {
    const seatedList = byTable.get(tableNumber).sort((a, b) => a.seat - b.seat);
    const seatMap = new Map(seatedList.map((entry) => [entry.seat, entry]));
    const highestSeat = Math.max(maxSeats, ...seatedList.map((e) => e.seat), 0);
    const seats = [];
    for (let s = 1; s <= highestSeat; s++) {
      seats.push({
        seatNumber: s,
        occupant: seatMap.get(s) || null,
      });
    }
    return {
      tableNumber,
      count: seatedList.length,
      seats,
      players: seatedList,
    };
  });

  return { tables, unseated, assignments, activeCount: active.length };
}

export function getBalanceStatus(players = [], rawAssignments = {}, seatsPerTable = 9) {
  const maxSeats = sanitizeSeatsPerTable(seatsPerTable);
  const { tables, unseated, assignments, activeCount } = buildTablesView(players, rawAssignments, maxSeats);
  const seatedCount = activeCount - unseated.length;
  const optimalTables = computeOptimalTableCount(activeCount, maxSeats);

  if (tables.length === 0) {
    return {
      tables,
      unseated,
      assignments,
      activeCount,
      seatedCount,
      optimalTables,
      hasSeating: false,
      minSize: 0,
      maxSize: 0,
      needsBalance: false,
      canBreakTable: false,
      breakTableNumber: null,
      hasOverfullTable: false,
      statusLabel: activeCount > 0 ? 'Not seated yet' : 'No active players',
    };
  }

  const counts = tables.map((t) => t.count);
  const minSize = Math.min(...counts);
  const maxSize = Math.max(...counts);
  const hasOverfullTable = maxSize > maxSeats;
  const canBreakTable = tables.length > optimalTables;
  const smallestTable = [...tables].sort((a, b) => a.count - b.count || b.tableNumber - a.tableNumber)[0];
  const needsBalance = unseated.length > 0 || canBreakTable || hasOverfullTable || (maxSize - minSize > 1);

  let statusLabel = 'Balanced';
  if (unseated.length > 0) {
    statusLabel = `${unseated.length} unseated player${unseated.length === 1 ? '' : 's'}`;
  } else if (canBreakTable) {
    statusLabel = `Ready to break Table ${smallestTable.tableNumber}`;
  } else if (hasOverfullTable) {
    statusLabel = `Table exceeds ${maxSeats} seats`;
  } else if (maxSize - minSize > 1) {
    statusLabel = `Unbalanced (${maxSize} vs ${minSize})`;
  }

  return {
    tables,
    unseated,
    assignments,
    activeCount,
    seatedCount,
    optimalTables,
    hasSeating: true,
    minSize,
    maxSize,
    needsBalance,
    canBreakTable,
    breakTableNumber: canBreakTable ? smallestTable.tableNumber : null,
    hasOverfullTable,
    statusLabel,
  };
}

/**
 * Randomly seats all active players evenly across the minimum needed tables.
 */
export function assignRandomSeats(players = [], seatsPerTable = 9) {
  const maxSeats = sanitizeSeatsPerTable(seatsPerTable);
  const active = shuffle(getActivePlayers(players));
  const tableCount = computeOptimalTableCount(active.length, maxSeats);
  const assignments = {};

  const tableSeats = {};
  for (let t = 1; t <= tableCount; t++) {
    tableSeats[t] = shuffle(Array.from({ length: maxSeats }, (_, i) => i + 1));
  }

  active.forEach((p, idx) => {
    const table = (idx % tableCount) + 1;
    const seat = tableSeats[table].pop();
    assignments[String(p.id)] = { table, seat };
  });

  return {
    assignments,
    tablesCount: tableCount,
    seatsPerTable: maxSeats,
    moves: [],
    timestamp: Date.now(),
  };
}

/**
 * Minimal-move table balancing and automatic table breaking.
 * Returns { assignments, moves, brokeTables, tablesCount }.
 */
export function rebalanceTables(players = [], currentAssignments = {}, seatsPerTable = 9) {
  const maxSeats = sanitizeSeatsPerTable(seatsPerTable);
  const active = getActivePlayers(players);
  const activeIds = active.map((p) => String(p.id));
  const nameById = new Map(active.map((p) => [String(p.id), p.name || `Player ${p.id}`]));
  const assignments = pruneAndNormalizeAssignments(players, currentAssignments);
  const moves = [];
  const brokeTables = [];
  const ts = Date.now();

  if (active.length === 0) {
    return { assignments: {}, moves: [], brokeTables: [], tablesCount: 1 };
  }

  // If no one is seated yet, just run a fresh random draw
  if (Object.keys(assignments).length === 0) {
    const fresh = assignRandomSeats(players, maxSeats);
    return { ...fresh, brokeTables: [] };
  }

  const getCountsMap = () => {
    const map = new Map();
    for (const id of activeIds) {
      const pos = assignments[id];
      if (!pos) continue;
      if (!map.has(pos.table)) map.set(pos.table, []);
      map.get(pos.table).push(id);
    }
    return map;
  };

  const optimalTables = computeOptimalTableCount(active.length, maxSeats);

  // 1. Break extra tables (smallest first, tie-break highest table number)
  let guard = 0;
  while (guard++ < 100) {
    const counts = getCountsMap();
    const tableNums = [...counts.keys()].sort((a, b) => a - b);
    if (tableNums.length <= optimalTables) break;

    const toBreak = [...tableNums].sort(
      (a, b) => counts.get(a).length - counts.get(b).length || b - a
    )[0];
    const occupants = shuffle(counts.get(toBreak));
    const remainingTables = tableNums.filter((t) => t !== toBreak);
    brokeTables.push(toBreak);

    for (const pid of occupants) {
      const from = assignments[pid];
      // Place on the shortest remaining table with an open seat
      const targetTable = [...remainingTables]
        .filter((t) => getOpenSeatsForTable(t, activeIds, assignments, maxSeats).length > 0)
        .sort((a, b) => {
          const ca = activeIds.filter((id) => assignments[id]?.table === a).length;
          const cb = activeIds.filter((id) => assignments[id]?.table === b).length;
          return ca - cb || a - b;
        })[0];
      if (!targetTable) break;
      const openSeats = shuffle(getOpenSeatsForTable(targetTable, activeIds, assignments, maxSeats));
      const newSeat = openSeats[0];
      assignments[pid] = { table: targetTable, seat: newSeat };
      moves.push({
        id: `mv_${ts}_${moves.length}`,
        playerId: pid,
        playerName: nameById.get(pid) || `Player ${pid}`,
        fromTable: from.table,
        fromSeat: from.seat,
        toTable: targetTable,
        toSeat: newSeat,
        reason: `Break Table ${toBreak}`,
        timestamp: ts,
      });
    }
  }

  // 2. Seat any unseated active players onto shortest tables (creating a table only if all are full)
  for (const pid of activeIds) {
    if (assignments[pid]) continue;
    const counts = getCountsMap();
    const tableNums = [...counts.keys()].sort((a, b) => a - b);
    let targetTable = tableNums
      .filter((t) => getOpenSeatsForTable(t, activeIds, assignments, maxSeats).length > 0)
      .sort((a, b) => counts.get(a).length - counts.get(b).length || a - b)[0];
    if (!targetTable) {
      targetTable = tableNums.length > 0 ? Math.max(...tableNums) + 1 : 1;
    }
    const openSeats = shuffle(getOpenSeatsForTable(targetTable, activeIds, assignments, maxSeats));
    const newSeat = openSeats[0] || 1;
    assignments[pid] = { table: targetTable, seat: newSeat };
    moves.push({
      id: `mv_${ts}_${moves.length}`,
      playerId: pid,
      playerName: nameById.get(pid) || `Player ${pid}`,
      fromTable: null,
      fromSeat: null,
      toTable: targetTable,
      toSeat: newSeat,
      reason: 'New seat',
      timestamp: ts,
    });
  }

  // 3. Move any players overflowing maxSeats on a table
  guard = 0;
  while (guard++ < 100) {
    const counts = getCountsMap();
    const tableNums = [...counts.keys()].sort((a, b) => a - b);
    const overfull = tableNums.find((t) => counts.get(t).length > maxSeats);
    if (!overfull) break;

    const occupants = shuffle(counts.get(overfull));
    const pid = occupants[0];
    const from = assignments[pid];
    let targetTable = tableNums
      .filter((t) => t !== overfull && getOpenSeatsForTable(t, activeIds, assignments, maxSeats).length > 0)
      .sort((a, b) => counts.get(a).length - counts.get(b).length || a - b)[0];
    if (!targetTable) {
      targetTable = Math.max(...tableNums) + 1;
    }
    const openSeats = shuffle(getOpenSeatsForTable(targetTable, activeIds, assignments, maxSeats));
    const newSeat = openSeats[0] || 1;
    assignments[pid] = { table: targetTable, seat: newSeat };
    moves.push({
      id: `mv_${ts}_${moves.length}`,
      playerId: pid,
      playerName: nameById.get(pid) || `Player ${pid}`,
      fromTable: from.table,
      fromSeat: from.seat,
      toTable: targetTable,
      toSeat: newSeat,
      reason: 'Overflow seat',
      timestamp: ts,
    });
  }

  // 4. Balance tables until max - min <= 1
  guard = 0;
  while (guard++ < 100) {
    const counts = getCountsMap();
    const tableNums = [...counts.keys()].sort((a, b) => a - b);
    if (tableNums.length <= 1) break;

    const sortedBySize = [...tableNums].sort(
      (a, b) => counts.get(b).length - counts.get(a).length || b - a
    );
    const biggest = sortedBySize[0];
    const smallest = sortedBySize[sortedBySize.length - 1];
    if (counts.get(biggest).length - counts.get(smallest).length <= 1) break;

    const openSeats = shuffle(getOpenSeatsForTable(smallest, activeIds, assignments, maxSeats));
    if (openSeats.length === 0) break;

    const pid = shuffle(counts.get(biggest))[0];
    const from = assignments[pid];
    const newSeat = openSeats[0];
    assignments[pid] = { table: smallest, seat: newSeat };
    moves.push({
      id: `mv_${ts}_${moves.length}`,
      playerId: pid,
      playerName: nameById.get(pid) || `Player ${pid}`,
      fromTable: from.table,
      fromSeat: from.seat,
      toTable: smallest,
      toSeat: newSeat,
      reason: 'Balance tables',
      timestamp: ts,
    });
  }

  const finalCounts = getCountsMap();
  return {
    assignments,
    moves,
    brokeTables,
    tablesCount: Math.max(1, finalCounts.size),
  };
}

/**
 * Seats one newly registered or re-entered player onto the shortest table.
 */
export function assignSinglePlayerSeat(currentAssignments = {}, playerId, players = [], seatsPerTable = 9) {
  const maxSeats = sanitizeSeatsPerTable(seatsPerTable);
  const assignments = pruneAndNormalizeAssignments(players, currentAssignments);
  const key = String(playerId);
  if (assignments[key]) return { assignments, seatInfo: assignments[key] };

  const activeIds = getActivePlayers(players).map((p) => String(p.id));
  const counts = new Map();
  for (const id of activeIds) {
    const pos = assignments[id];
    if (!pos) continue;
    counts.set(pos.table, (counts.get(pos.table) || 0) + 1);
  }
  const tableNums = [...counts.keys()].sort((a, b) => a - b);
  let targetTable = tableNums
    .filter((t) => getOpenSeatsForTable(t, activeIds, assignments, maxSeats).length > 0)
    .sort((a, b) => (counts.get(a) || 0) - (counts.get(b) || 0) || a - b)[0];
  if (!targetTable) {
    targetTable = tableNums.length > 0 ? Math.max(...tableNums) + 1 : 1;
  }
  const openSeats = shuffle(getOpenSeatsForTable(targetTable, activeIds, assignments, maxSeats));
  const newSeat = openSeats[0] || 1;
  assignments[key] = { table: targetTable, seat: newSeat };
  return { assignments, seatInfo: { table: targetTable, seat: newSeat } };
}

/**
 * Moves a player to (toTable, toSeat), swapping if that seat is currently occupied.
 */
export function movePlayerToSeat(currentAssignments = {}, playerId, toTable, toSeat, players = []) {
  const assignments = pruneAndNormalizeAssignments(players, currentAssignments);
  const key = String(playerId);
  const destTable = Math.max(1, Math.round(Number(toTable) || 1));
  const destSeat = Math.max(1, Math.round(Number(toSeat) || 1));
  const prevPos = assignments[key] || null;

  const occupantId = Object.keys(assignments).find(
    (id) => id !== key && assignments[id].table === destTable && assignments[id].seat === destSeat
  );

  if (occupantId && prevPos) {
    assignments[occupantId] = { table: prevPos.table, seat: prevPos.seat };
  } else if (occupantId && !prevPos) {
    delete assignments[occupantId];
  }

  assignments[key] = { table: destTable, seat: destSeat };

  const activeMap = new Map(getActivePlayers(players).map((p) => [String(p.id), p.name || `Player ${p.id}`]));
  const moves = [
    {
      id: `mv_${Date.now()}_m`,
      playerId: key,
      playerName: activeMap.get(key) || `Player ${key}`,
      fromTable: prevPos?.table ?? null,
      fromSeat: prevPos?.seat ?? null,
      toTable: destTable,
      toSeat: destSeat,
      reason: occupantId ? 'Manual swap' : 'Manual move',
      timestamp: Date.now(),
    },
  ];
  if (occupantId && prevPos) {
    moves.push({
      id: `mv_${Date.now()}_s`,
      playerId: occupantId,
      playerName: activeMap.get(occupantId) || `Player ${occupantId}`,
      fromTable: destTable,
      fromSeat: destSeat,
      toTable: prevPos.table,
      toSeat: prevPos.seat,
      reason: 'Manual swap',
      timestamp: Date.now(),
    });
  }

  const usedTables = new Set(Object.values(assignments).map((p) => p.table));
  return {
    assignments,
    moves,
    tablesCount: Math.max(1, usedTables.size),
  };
}
