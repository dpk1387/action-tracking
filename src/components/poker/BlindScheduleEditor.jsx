import React from 'react';
import { Plus, X, ChevronUp, ChevronDown, GripVertical, Coffee, Coins } from 'lucide-react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { suggestAnte, formatKM, parseAmount } from '@/lib/poker';
import { suggestNextBlinds, suggestNextAnte } from '@/lib/tournamentStructures';

export default function BlindScheduleEditor({ schedule, onChange, anteType, chipDenominations, allowBreaks = true, isBombPot = false, shortDeck = false, scale1000 = false }) {
  // Suggested levels come back at base scale; with x1,000 on, store them scaled
  // as K/M strings so new rows match the rest of the table.
  const sc = (v) => (scale1000 ? formatKM(((parseAmount(v) ?? Number(v)) || 0) * 1000) : v);
  const isBBA = !isBombPot && !shortDeck && anteType === 'bba';
  const isBtnAnte = !isBombPot && !shortDeck && anteType === 'btn_ante';
  const isSBHalfAnte = !isBombPot && !shortDeck && anteType === 'sb_half_ante';
  const isNone = !isBombPot && !shortDeck && (anteType === 'none' || anteType === 'three_blinds');
  const isTraditional = isBombPot || (!shortDeck && anteType === 'traditional');

  const ensureType = (item) => {
    if (item.type === 'color_up') {
      return { type: 'break', minutes: item.minutes || 2, isColorUp: true, race: item.race || { retired: '25', replacement: '100' } };
    }
    if (item.type === 'break') return item;
    return { type: 'level', ...item };
  };

  const updateRow = (i, field, value) => {
    onChange(schedule.map((l, idx) => {
      if (idx !== i) return l;
      const item = ensureType(l);
      const next = { ...item, [field]: value };
      if (next.type === 'level' && shortDeck && field === 'smallBlind') next.ante = value;
      else if (next.type === 'level' && (isBBA || isBtnAnte) && field === 'bigBlind') next.ante = value;
      else if (next.type === 'level' && isSBHalfAnte && field === 'bigBlind') next.ante = formatKM(Math.max(1, Math.round((parseAmount(value) ?? Number(value)) * 0.5)));
      else if (next.type === 'level' && isTraditional && field === 'bigBlind') next.ante = formatKM(suggestAnte(parseAmount(value) ?? Number(value)));
      return next;
    }));
  };

  const addLevel = () => {
    if (isBombPot) {
      const nextAnte = suggestNextAnte(schedule, chipDenominations);
      onChange([...schedule, {
        type: 'level',
        smallBlind: 0,
        bigBlind: 0,
        ante: formatKM(nextAnte),
        minutes: '',
      }]);
      return;
    }
    const suggestion = suggestNextBlinds(schedule, chipDenominations);
    onChange([...schedule, {
      type: 'level',
      smallBlind: sc(suggestion.smallBlind),
      bigBlind: sc(suggestion.bigBlind),
      ante: shortDeck
        ? sc(suggestion.smallBlind)
        : (isBBA || isBtnAnte)
        ? sc(suggestion.bigBlind)
        : isSBHalfAnte
        ? sc(Math.max(1, Math.round(suggestion.bigBlind * 0.5)))
        : (isTraditional ? sc(suggestAnte(suggestion.bigBlind)) : 0),
      minutes: '',
    }]);
  };

  const addBreak = () => {
    onChange([...schedule, { type: 'break', minutes: 10, race: null }]);
  };

  const addColorUp = () => {
    onChange([...schedule, { type: 'break', minutes: 2, isColorUp: true, race: { retired: '25', replacement: '100' } }]);
  };

  const remove = (i) => onChange(schedule.filter((_, idx) => idx !== i));

  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= schedule.length) return;
    const arr = [...schedule];
    [arr[i], arr[j]] = [arr[j], arr[i]];
    onChange(arr);
  };

  const onDragEnd = (result) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    const arr = [...schedule];
    const [moved] = arr.splice(result.source.index, 1);
    arr.splice(result.destination.index, 0, moved);
    onChange(arr);
  };

  const setRace = (i, race) => updateRow(i, 'race', race);

  return (
    <div className="rounded-lg border border-[#2a2f37] bg-[#15181d] p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="text-xs text-slate-400">
          {isBombPot ? 'Ante schedule – drag or use arrows to reorder' : 'Blind schedule – drag or use arrows to reorder'}
        </div>
      </div>
      {isBombPot && (
        <div className="flex items-center gap-1.5 px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          <span className="w-[14px] shrink-0" />
          <span className="w-6 shrink-0">Lvl</span>
          <span className="flex-1">Ante</span>
          <span className="w-20 text-right pr-7">Duration</span>
        </div>
      )}
      <DragDropContext onDragEnd={onDragEnd}>
        <Droppable droppableId="schedule">
          {(provided) => (
            <div ref={provided.innerRef} {...provided.droppableProps} className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {schedule.map((l, i) => {
                const item = ensureType(l);
                if (item.type === 'break') {
                  const isColorUpBreak = Boolean(item.isColorUp || (item.race && (item.race.retired || item.race.replacement)));
                  return (
                    <Draggable key={`row-${i}`} draggableId={`row-${i}`} index={i}>
                      {(prov, snap) => (
                        <div
                          ref={prov.innerRef}
                          {...prov.draggableProps}
                          className={`flex items-center gap-1.5 rounded border px-2 py-1.5 ${
                            isColorUpBreak
                              ? 'border-purple-800/80 bg-purple-950/35'
                              : 'border-[#6b5a2a] bg-[#2a2418]'
                          } ${snap.isDragging ? 'shadow-lg' : ''}`}
                        >
                          <span {...prov.dragHandleProps} className="text-slate-600 cursor-grab active:cursor-grabbing shrink-0 hover:text-slate-400">
                            <GripVertical size={14} />
                          </span>
                          {isColorUpBreak ? (
                            <Coins size={14} className="text-purple-400 shrink-0" />
                          ) : (
                            <Coffee size={14} className="text-amber-400 shrink-0" />
                          )}
                          <span className={`text-[11px] font-semibold shrink-0 ${isColorUpBreak ? 'text-purple-300' : 'text-amber-300 font-medium'}`}>
                            {isColorUpBreak ? 'Color up' : 'Break'}
                          </span>
                          <input
                            type="number"
                            min="1"
                            value={item.minutes || (isColorUpBreak ? 2 : 10)}
                            onChange={(e) => updateRow(i, 'minutes', Number(e.target.value) > 0 ? Number(e.target.value) : (isColorUpBreak ? 2 : 10))}
                            className="w-14 rounded bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white text-sm text-right"
                          />
                          <span className="text-[11px] text-slate-500">min</span>
                          <button
                            type="button"
                            onClick={() => setRace(i, item.race ? null : { retired: '25', replacement: '100' })}
                            className={`rounded px-2 py-1 text-xs shrink-0 ${item.race ? 'bg-[#4a5a4a] text-white' : 'bg-[#2a2f37] text-slate-300 hover:bg-[#363c45]'}`}
                          >
                            {item.race ? 'Race on' : '+ Race'}
                          </button>
                          {item.race && (
                            <div className="flex items-center gap-1 shrink-0">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={item.race.retired || ''}
                                onChange={(e) => setRace(i, { ...item.race, retired: e.target.value })}
                                onBlur={(e) => {
                                  const p = parseAmount(e.target.value);
                                  if (p != null) setRace(i, { ...item.race, retired: formatKM(p) });
                                }}
                                placeholder="retire"
                                className="w-16 rounded bg-[#1e2227] border border-[#2a2f37] px-1.5 py-1 text-white text-xs"
                              />
                              <span className="text-slate-500 text-xs">→</span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={item.race.replacement || ''}
                                onChange={(e) => setRace(i, { ...item.race, replacement: e.target.value })}
                                onBlur={(e) => {
                                  const p = parseAmount(e.target.value);
                                  if (p != null) setRace(i, { ...item.race, replacement: formatKM(p) });
                                }}
                                placeholder="replace"
                                className="w-16 rounded bg-[#1e2227] border border-[#2a2f37] px-1.5 py-1 text-white text-xs"
                              />
                            </div>
                          )}
                          <div className="flex flex-col shrink-0 leading-none ml-auto">
                            <button onClick={() => move(i, -1)} disabled={i === 0} className="text-slate-500 hover:text-white disabled:opacity-20"><ChevronUp size={14} /></button>
                            <button onClick={() => move(i, 1)} disabled={i === schedule.length - 1} className="text-slate-500 hover:text-white disabled:opacity-20"><ChevronDown size={14} /></button>
                          </div>
                          <button onClick={() => remove(i)} className="text-slate-500 hover:text-rose-400 shrink-0"><X size={14} /></button>
                        </div>
                      )}
                    </Draggable>
                  );
                }
                if (item.type === 'color_up') {
                  const race = item.race || { retired: '', replacement: '' };
                  return (
                    <Draggable key={`row-${i}`} draggableId={`row-${i}`} index={i}>
                      {(prov, snap) => (
                        <div
                          ref={prov.innerRef}
                          {...prov.draggableProps}
                          className={`flex items-center gap-1.5 rounded border border-purple-800/70 bg-purple-950/30 px-2 py-1.5 ${snap.isDragging ? 'shadow-lg' : ''}`}
                        >
                          <span {...prov.dragHandleProps} className="text-slate-600 cursor-grab active:cursor-grabbing shrink-0 hover:text-slate-400">
                            <GripVertical size={14} />
                          </span>
                          <Coins size={14} className="text-purple-400 shrink-0" />
                          <span className="text-[11px] text-purple-300 font-semibold shrink-0">Color up</span>
                          <div className="flex items-center gap-1.5 shrink-0 ml-1">
                            <span className="text-[10px] text-slate-400">Retire:</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={race.retired || ''}
                              onChange={(e) => setRace(i, { ...race, retired: e.target.value })}
                              onBlur={(e) => {
                                const p = parseAmount(e.target.value);
                                if (p != null) setRace(i, { ...race, retired: formatKM(p) });
                              }}
                              placeholder="25"
                              className="w-16 rounded bg-[#1e2227] border border-[#2a2f37] px-1.5 py-1 text-white text-xs"
                            />
                            <span className="text-slate-500 text-xs">→</span>
                            <span className="text-[10px] text-slate-400">Replace:</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={race.replacement || ''}
                              onChange={(e) => setRace(i, { ...race, replacement: e.target.value })}
                              onBlur={(e) => {
                                const p = parseAmount(e.target.value);
                                if (p != null) setRace(i, { ...race, replacement: formatKM(p) });
                              }}
                              placeholder="100"
                              className="w-16 rounded bg-[#1e2227] border border-[#2a2f37] px-1.5 py-1 text-white text-xs"
                            />
                          </div>
                          <div className="flex flex-col shrink-0 leading-none ml-auto">
                            <button onClick={() => move(i, -1)} disabled={i === 0} className="text-slate-500 hover:text-white disabled:opacity-20"><ChevronUp size={14} /></button>
                            <button onClick={() => move(i, 1)} disabled={i === schedule.length - 1} className="text-slate-500 hover:text-white disabled:opacity-20"><ChevronDown size={14} /></button>
                          </div>
                          <button onClick={() => remove(i)} className="text-slate-500 hover:text-rose-400 shrink-0"><X size={14} /></button>
                        </div>
                      )}
                    </Draggable>
                  );
                }
                const levelNum = schedule.filter((s, j) => s.type !== 'break' && s.type !== 'color_up' && j <= i).length;
                return (
                  <Draggable key={`row-${i}`} draggableId={`row-${i}`} index={i}>
                    {(prov, snap) => (
                      <div
                        ref={prov.innerRef}
                        {...prov.draggableProps}
                        className={`flex items-center gap-1.5 rounded ${snap.isDragging ? 'bg-[#1e2227] shadow-lg' : ''}`}
                      >
                        <span {...prov.dragHandleProps} className="text-slate-600 cursor-grab active:cursor-grabbing shrink-0 hover:text-slate-400">
                          <GripVertical size={14} />
                        </span>
                        <span className="text-[11px] text-slate-500 w-6 shrink-0">{levelNum}</span>
                        {!isBombPot && (
                          <>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={item.smallBlind}
                              onChange={(e) => updateRow(i, 'smallBlind', e.target.value)}
                              onBlur={(e) => {
                                const p = parseAmount(e.target.value);
                                if (p != null) updateRow(i, 'smallBlind', formatKM(p));
                              }}
                              className="flex-1 min-w-0 rounded bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white text-sm"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              value={item.bigBlind}
                              onChange={(e) => updateRow(i, 'bigBlind', e.target.value)}
                              onBlur={(e) => {
                                const p = parseAmount(e.target.value);
                                if (p != null) updateRow(i, 'bigBlind', formatKM(p));
                              }}
                              className="flex-1 min-w-0 rounded bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white text-sm"
                            />
                          </>
                        )}
                        {!shortDeck && (
                        <input
                          type="text"
                          inputMode="decimal"
                          value={
                            isBombPot
                              ? (item.ante === 0 || item.ante === '0' ? '0' : (item.ante ?? ''))
                              : (isBBA || isBtnAnte)
                              ? item.bigBlind
                              : isSBHalfAnte
                              ? formatKM(Math.max(1, Math.round((parseAmount(item.bigBlind) ?? Number(item.bigBlind)) * 0.5)))
                              : isTraditional
                              ? (item.ante === 0 || item.ante === '0' ? '0' : (item.ante ?? ''))
                              : (item.ante || 0)
                          }
                          disabled={!isBombPot && (isBBA || isBtnAnte || isSBHalfAnte || isNone)}
                          placeholder={isBombPot || isTraditional ? 'Ante' : undefined}
                          onChange={(e) => updateRow(i, 'ante', e.target.value)}
                          onBlur={(e) => {
                            const p = parseAmount(e.target.value);
                            if (p != null) updateRow(i, 'ante', formatKM(p));
                          }}
                          className="flex-1 min-w-0 rounded bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white text-sm disabled:opacity-40"
                        />
                        )}
                        <input type="number" min="0" value={item.minutes || ''} onChange={(e) => updateRow(i, 'minutes', e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))} placeholder="—" title="Level duration in minutes" className="w-14 rounded bg-[#1e2227] border border-[#2a2f37] px-1.5 py-1 text-white text-xs text-right" />
                        <span className="text-[10px] text-slate-500 shrink-0">min</span>
                        <div className="flex flex-col shrink-0 leading-none">
                          <button onClick={() => move(i, -1)} disabled={i === 0} className="text-slate-500 hover:text-white disabled:opacity-20 disabled:cursor-not-allowed"><ChevronUp size={14} /></button>
                          <button onClick={() => move(i, 1)} disabled={i === schedule.length - 1} className="text-slate-500 hover:text-white disabled:opacity-20 disabled:cursor-not-allowed"><ChevronDown size={14} /></button>
                        </div>
                        <button onClick={() => remove(i)} className="text-slate-500 hover:text-rose-400 shrink-0"><X size={14} /></button>
                      </div>
                    )}
                  </Draggable>
                );
              })}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
      <div className="mt-2 flex items-center gap-3">
        <button onClick={addLevel} className="flex items-center gap-1 text-xs text-emerald-300 hover:text-emerald-200 cursor-pointer"><Plus size={14} /> Add level</button>
        {allowBreaks && (
          <>
            <button onClick={addBreak} className="flex items-center gap-1 text-xs text-amber-300 hover:text-amber-200 cursor-pointer"><Plus size={14} /> Add break</button>
            <button onClick={addColorUp} className="flex items-center gap-1 text-xs text-purple-300 hover:text-purple-200 cursor-pointer"><Plus size={14} /> Add color up</button>
          </>
        )}
      </div>
    </div>
  );
}
