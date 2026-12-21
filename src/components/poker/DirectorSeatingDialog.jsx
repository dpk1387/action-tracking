import React, { useMemo, useState } from 'react';
import { X, Shuffle, Scale, Users, ArrowRight, Check } from 'lucide-react';
import { getBalanceStatus, sanitizeSeatsPerTable } from '@/lib/tdSeating';

export default function DirectorSeatingDialog({
  isOpen,
  directorState,
  onSetSeatsPerTable,
  onRandomize,
  onRebalance,
  onMovePlayer,
  onClearMoves,
  onClose,
}) {
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);
  const [lastBatchMoves, setLastBatchMoves] = useState([]);

  const seatsPerTable = sanitizeSeatsPerTable(directorState?.seating?.seatsPerTable ?? 9);
  const assignments = directorState?.seating?.assignments || {};
  const players = directorState?.players || [];
  const moveHistory = directorState?.seating?.moves || [];

  const status = useMemo(
    () => getBalanceStatus(players, assignments, seatsPerTable),
    [players, assignments, seatsPerTable]
  );

  if (!isOpen) return null;

  const selectedPlayer = selectedPlayerId
    ? status.tables.flatMap((t) => t.players).find((p) => p.id === selectedPlayerId) ||
      status.unseated
        .filter((p) => String(p.id) === selectedPlayerId)
        .map((p) => ({ id: String(p.id), name: p.name || `Player ${p.id}`, table: null, seat: null }))[0]
    : null;

  const handleSeatClick = (tableNumber, seatNumber, occupant) => {
    if (!selectedPlayerId) {
      if (occupant) setSelectedPlayerId(occupant.id);
      return;
    }
    if (occupant && occupant.id === selectedPlayerId) {
      setSelectedPlayerId(null);
      return;
    }
    const result = onMovePlayer(selectedPlayerId, tableNumber, seatNumber);
    if (result?.moves?.length) setLastBatchMoves(result.moves);
    setSelectedPlayerId(null);
  };

  const handleRandomize = () => {
    onRandomize(seatsPerTable);
    setSelectedPlayerId(null);
    setLastBatchMoves([]);
  };

  const handleRebalance = () => {
    const result = onRebalance(seatsPerTable);
    setSelectedPlayerId(null);
    setLastBatchMoves(result?.moves || []);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-[#12161f] border border-slate-800 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl text-slate-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 shrink-0 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 shrink-0">
              <Users size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white">Seating & Table Balancing</h2>
              <p className="text-xs text-slate-400 truncate">
                {status.activeCount} active · {status.hasSeating ? `${status.tables.length} table${status.tables.length === 1 ? '' : 's'}` : `${status.optimalTables} table${status.optimalTables === 1 ? '' : 's'} recommended`} ·{' '}
                <span className={status.needsBalance ? 'text-amber-300 font-medium' : status.hasSeating ? 'text-emerald-400 font-medium' : 'text-slate-400'}>
                  {status.statusLabel}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors shrink-0"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-5 py-3 border-b border-slate-800/80 bg-[#0e1219] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <label htmlFor="td-seats-per-table" className="text-xs font-medium text-slate-400 whitespace-nowrap">
              Max seats / table
            </label>
            <select
              id="td-seats-per-table"
              value={seatsPerTable}
              onChange={(e) => onSetSeatsPerTable(Number(e.target.value))}
              className="rounded-lg bg-[#151921] border border-slate-700 text-slate-100 text-xs font-semibold px-2.5 py-1.5 focus:outline-none focus:border-sky-500 cursor-pointer tabular-nums"
            >
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={n}>
                  {n}-max
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRandomize}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Shuffle size={13} className="text-sky-400" />
              {status.hasSeating ? 'Redraw All Seats' : 'Randomize Seat Draw'}
            </button>

            <button
              type="button"
              disabled={!status.hasSeating || !status.needsBalance}
              onClick={handleRebalance}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border whitespace-nowrap shrink-0 transition-colors ${
                status.hasSeating && status.needsBalance
                  ? 'bg-amber-600 hover:bg-amber-500 border-amber-500 text-white cursor-pointer'
                  : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Scale size={13} />
              {status.canBreakTable ? `Break Table ${status.breakTableNumber}` : 'Balance Tables'}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* Active selection helper */}
          {selectedPlayer && (
            <div className="rounded-xl border border-sky-500/40 bg-sky-950/30 px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
              <span className="text-sky-200">
                Moving <strong className="text-white">{selectedPlayer.name}</strong>
                {selectedPlayer.table ? ` (from Table ${selectedPlayer.table} Seat ${selectedPlayer.seat})` : ' (unseated)'}. Click any empty seat to move or another player to swap.
              </span>
              <button
                type="button"
                onClick={() => setSelectedPlayerId(null)}
                className="text-sky-300 hover:text-white font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Latest balancing moves */}
          {(lastBatchMoves.length > 0 || moveHistory.length > 0) && (
            <div className="rounded-xl border border-slate-800 bg-[#0e1219] p-4">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-semibold text-slate-300">
                  {lastBatchMoves.length > 0 ? 'Move instructions (announce to players)' : 'Recent seat moves'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLastBatchMoves([]);
                    onClearMoves?.();
                  }}
                  className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  Clear log
                </button>
              </div>
              <div className="divide-y divide-slate-800/80 max-h-36 overflow-y-auto">
                {(lastBatchMoves.length > 0 ? lastBatchMoves : moveHistory.slice(0, 8)).map((mv) => (
                  <div key={mv.id} className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-white truncate">{mv.playerName}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-400">{mv.reason}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-slate-300 tabular-nums shrink-0">
                      <span>{mv.fromTable ? `T${mv.fromTable} S${mv.fromSeat}` : 'New'}</span>
                      <ArrowRight size={12} className="text-amber-400" />
                      <span className="text-emerald-300 font-semibold">T{mv.toTable} S{mv.toSeat}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Unseated players list */}
          {status.hasSeating && status.unseated.length > 0 && (
            <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 p-4">
              <div className="text-xs font-semibold text-amber-300 mb-2">
                Unseated Players ({status.unseated.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {status.unseated.map((p) => {
                  const id = String(p.id);
                  const isSelected = selectedPlayerId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedPlayerId(isSelected ? null : id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-[#151921] border-amber-700/50 text-amber-100 hover:bg-slate-800'
                      }`}
                    >
                      {p.name || `Player ${p.id}`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Empty state */}
          {!status.hasSeating ? (
            <div className="rounded-2xl border border-dashed border-slate-700/80 bg-[#0e1219] py-12 px-6 text-center">
              <Users size={28} className="mx-auto text-slate-500 mb-3" />
              <h3 className="text-sm font-semibold text-white mb-1">No seat draw created yet</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto mb-5">
                Assign all {status.activeCount} active players evenly across {status.optimalTables} table{status.optimalTables === 1 ? '' : 's'} ({seatsPerTable}-max). Late registrations will auto-seat onto the shortest table, and you can balance or break tables with minimal moves anytime.
              </p>
              <button
                type="button"
                onClick={handleRandomize}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Shuffle size={14} />
                Create Random Seat Draw
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {status.tables.map((table) => {
                const isBreakTarget = status.breakTableNumber === table.tableNumber;
                return (
                  <div
                    key={table.tableNumber}
                    className={`rounded-xl border bg-[#151921] overflow-hidden ${
                      isBreakTarget ? 'border-amber-600/60' : 'border-slate-800'
                    }`}
                  >
                    <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-[#0e1219]">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">Table {table.tableNumber}</span>
                        {isBreakTarget && (
                          <span className="text-[11px] font-medium text-amber-300">· Break next</span>
                        )}
                      </div>
                      <span className="text-xs font-mono text-slate-400 tabular-nums">
                        {table.count} / {seatsPerTable}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-800/70">
                      {table.seats.map(({ seatNumber, occupant }) => {
                        const isSelected = occupant && selectedPlayerId === occupant.id;
                        const canDrop = Boolean(selectedPlayerId) && !isSelected;
                        return (
                          <button
                            key={seatNumber}
                            type="button"
                            onClick={() => handleSeatClick(table.tableNumber, seatNumber, occupant)}
                            className={`w-full px-4 py-2 flex items-center justify-between gap-3 text-left text-xs transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-sky-900/40 text-white'
                                : canDrop
                                ? 'hover:bg-emerald-950/30 text-slate-200'
                                : occupant
                                ? 'hover:bg-slate-800/50 text-slate-200'
                                : 'text-slate-500 hover:bg-slate-800/30'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="font-mono text-[11px] text-slate-500 w-10 shrink-0 tabular-nums">
                                Seat {seatNumber}
                              </span>
                              <span className={`truncate ${occupant ? 'font-medium text-slate-100' : 'italic text-slate-600'}`}>
                                {occupant ? occupant.name : 'Open seat'}
                              </span>
                            </div>
                            {isSelected && (
                              <span className="text-[11px] font-semibold text-sky-300 shrink-0">Selected</span>
                            )}
                            {!isSelected && canDrop && (
                              <span className="text-[11px] text-emerald-400 shrink-0">
                                {occupant ? 'Swap' : 'Move here'}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {status.hasSeating && !status.needsBalance && status.activeCount > 0 && (
            <div className="flex items-center justify-center gap-1.5 text-xs text-emerald-400 pt-1">
              <Check size={14} />
              <span>All active tables are balanced within 1 player.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
