import React, { useEffect, useRef, useState } from 'react';
import { Palette, Check } from 'lucide-react';
import { TABLE_THEMES, LIGHT_TABLE_THEMES, useTableAppearance } from '@/lib/tableAppearance';
import { useTheme } from '@/lib/ThemeContext';

/**
 * Reusable felt color theme picker.
 * - variant="grid": inline swatch grid (used inside SettingsModal)
 * - variant="button": compact header popover trigger synced globally via localStorage
 */
export default function TableThemePicker({
  variant = 'button',
  value = null,
  onChange = null,
  className = '',
}) {
  const { isLight } = useTheme();
  const [appearance, updateAppearance] = useTableAppearance();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const activeId = value ?? appearance.tableTheme ?? 'classic_green';
  const themes = isLight ? LIGHT_TABLE_THEMES : TABLE_THEMES;
  const activeTheme = themes.find((t) => t.id === activeId) || themes[0];

  const handleSelect = (id) => {
    if (onChange) {
      onChange(id);
    } else {
      updateAppearance({ tableTheme: id });
    }
    if (variant === 'button') setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (variant === 'grid') {
    return (
      <div className={`grid grid-cols-3 sm:grid-cols-4 gap-1.5 ${className}`}>
        {TABLE_THEMES.map((t) => {
          const preview = isLight
            ? LIGHT_TABLE_THEMES.find((lt) => lt.id === t.id) || t
            : t;
          const selected = activeId === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => handleSelect(t.id)}
              className={`group flex flex-col items-center gap-1 rounded-xl p-1.5 border cursor-pointer transition-all ${
                selected
                  ? 'border-amber-400 bg-amber-500/10 ring-1 ring-amber-400/50'
                  : 'border-slate-700/80 bg-[#12161c] hover:border-slate-500'
              }`}
              title={t.label}
            >
              <span
                className="relative w-full h-7 rounded-full border-2 flex items-center justify-center shadow-inner overflow-hidden"
                style={{
                  background: preview.swatch,
                  borderColor: preview.railBorder,
                }}
              >
                <span
                  className="w-[74%] h-[62%] rounded-full border"
                  style={{ borderColor: preview.innerBorder }}
                />
                {selected && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                    <Check size={12} className="text-amber-300 drop-shadow" />
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] font-semibold truncate w-full text-center ${
                  selected ? 'text-amber-300' : 'text-slate-300'
                }`}
              >
                {t.label.replace('Midnight ', 'Mid. ')}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1a1d22] hover:bg-[#252a32] border border-[#2a2f37] text-xs font-semibold text-slate-200 cursor-pointer transition-colors"
        title="Change table felt color"
        aria-label="Change table felt color"
      >
        <span
          className="w-3.5 h-3.5 rounded-full border shrink-0 shadow-inner"
          style={{ background: activeTheme.swatch, borderColor: activeTheme.railBorder }}
        />
        <Palette size={12} className="text-slate-400" />
        <span className="hidden sm:inline">Felt</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl border border-[#2a2f37] bg-[#14171c] p-3 shadow-2xl z-50 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Palette size={13} className="text-amber-300" /> Table Felt Color
            </span>
            <span className="text-[10px] font-semibold text-slate-400">
              {activeTheme.label}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {TABLE_THEMES.map((t) => {
              const preview = isLight
                ? LIGHT_TABLE_THEMES.find((lt) => lt.id === t.id) || t
                : t;
              const selected = activeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelect(t.id)}
                  className={`flex flex-col items-center gap-1 rounded-xl p-1.5 border cursor-pointer transition-all ${
                    selected
                      ? 'border-amber-400 bg-amber-500/10 ring-1 ring-amber-400/50'
                      : 'border-[#2a2f37] bg-[#1a1d22] hover:border-slate-500'
                  }`}
                >
                  <span
                    className="relative w-full h-7 rounded-full border-2 flex items-center justify-center shadow-inner"
                    style={{
                      background: preview.swatch,
                      borderColor: preview.railBorder,
                    }}
                  >
                    <span
                      className="w-[74%] h-[62%] rounded-full border"
                      style={{ borderColor: preview.innerBorder }}
                    />
                    {selected && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/25 rounded-full">
                        <Check size={12} className="text-amber-300 drop-shadow" />
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[10px] font-semibold truncate w-full text-center ${
                      selected ? 'text-amber-300' : 'text-slate-300'
                    }`}
                  >
                    {t.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
