// Shared visual appearance presets for Action Tracking live tables:
// felt themes, rail accents, hidden card backs, card face deck styles, and animation mode.

export const TABLE_THEMES = [
  {
    id: 'midnight',
    label: 'Midnight',
    swatch: 'linear-gradient(135deg, #27322a 0%, #19201c 60%, #111518 100%)',
    railBorder: '#364536',
    railShadow: 'inset 0 0 0 1px rgba(127,174,127,0.16), 0 18px 40px rgba(0,0,0,0.45)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #242d26 0%, #191e21 62%, #121518 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(52, 74, 58, 0.58) 0%, rgba(30, 40, 34, 0.42) 68%, rgba(16, 20, 22, 0.25) 100%)',
    innerBorder: 'rgba(127, 174, 127, 0.22)',
    cardBackBg: 'repeating-linear-gradient(45deg, #2f4033 0px, #2f4033 4px, #3b4f3f 4px, #3b4f3f 8px)',
    cardBackBorder: '#55705a',
    cardBackGlyph: '#99c79f',
    accentRing: 'rgba(127, 174, 127, 0.5)',
    activeSeatBg: 'rgba(42, 51, 41, 0.96)',
    activeSeatBorder: '#7fae7f',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatch: 'linear-gradient(135deg, #166534 0%, #0f4c28 55%, #072816 100%)',
    railBorder: '#6f4e37',
    railShadow: 'inset 0 0 0 2px rgba(217, 179, 108, 0.28), 0 20px 44px rgba(0,0,0,0.52)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #14532d 0%, #0b331c 62%, #071b10 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(22, 120, 62, 0.65) 0%, rgba(10, 66, 34, 0.45) 70%, rgba(4, 28, 14, 0.25) 100%)',
    innerBorder: 'rgba(217, 179, 108, 0.32)',
    cardBackBg: 'repeating-linear-gradient(45deg, #7f1d1d 0px, #7f1d1d 4px, #991b1b 4px, #991b1b 8px)',
    cardBackBorder: '#d6a45b',
    cardBackGlyph: '#fde68a',
    accentRing: 'rgba(52, 211, 153, 0.55)',
    activeSeatBg: 'rgba(14, 62, 36, 0.96)',
    activeSeatBorder: '#34d399',
  },
  {
    id: 'burgundy',
    label: 'Burgundy',
    swatch: 'linear-gradient(135deg, #7f1d1d 0%, #58121c 58%, #2a0a0f 100%)',
    railBorder: '#5a3228',
    railShadow: 'inset 0 0 0 2px rgba(234, 179, 8, 0.24), 0 20px 44px rgba(0,0,0,0.52)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #6b1d28 0%, #3d1018 62%, #1d080c 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(136, 35, 48, 0.55) 0%, rgba(74, 18, 28, 0.42) 70%, rgba(30, 8, 12, 0.25) 100%)',
    innerBorder: 'rgba(251, 191, 36, 0.28)',
    cardBackBg: 'repeating-linear-gradient(45deg, #1e293b 0px, #1e293b 4px, #334155 4px, #334155 8px)',
    cardBackBorder: '#d4af37',
    cardBackGlyph: '#fde68a',
    accentRing: 'rgba(251, 191, 36, 0.55)',
    activeSeatBg: 'rgba(72, 22, 28, 0.96)',
    activeSeatBorder: '#fbbf24',
  },
  {
    id: 'navy',
    label: 'Royal Navy',
    swatch: 'linear-gradient(135deg, #1e3a8a 0%, #172554 58%, #0b1120 100%)',
    railBorder: '#475569',
    railShadow: 'inset 0 0 0 1px rgba(148, 163, 184, 0.26), 0 20px 44px rgba(0,0,0,0.52)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #1e3a6d 0%, #112240 62%, #091224 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(37, 99, 235, 0.26) 0%, rgba(23, 37, 84, 0.48) 70%, rgba(9, 17, 34, 0.25) 100%)',
    innerBorder: 'rgba(125, 211, 252, 0.28)',
    cardBackBg: 'repeating-linear-gradient(45deg, #1e3a5f 0px, #1e3a5f 4px, #254b7a 4px, #254b7a 8px)',
    cardBackBorder: '#7dd3fc',
    cardBackGlyph: '#bae6fd',
    accentRing: 'rgba(56, 189, 248, 0.55)',
    activeSeatBg: 'rgba(20, 42, 74, 0.96)',
    activeSeatBorder: '#38bdf8',
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    swatch: 'linear-gradient(135deg, #27272a 0%, #18181b 58%, #09090b 100%)',
    railBorder: '#3f3f46',
    railShadow: 'inset 0 0 0 1px rgba(16, 185, 129, 0.22), 0 20px 44px rgba(0,0,0,0.6)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #202024 0%, #121215 62%, #09090b 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(44, 44, 52, 0.52) 0%, rgba(20, 20, 24, 0.45) 70%, rgba(8, 8, 10, 0.3) 100%)',
    innerBorder: 'rgba(52, 211, 153, 0.22)',
    cardBackBg: 'repeating-linear-gradient(45deg, #18181b 0px, #18181b 4px, #27272a 4px, #27272a 8px)',
    cardBackBorder: '#10b981',
    cardBackGlyph: '#6ee7b7',
    accentRing: 'rgba(16, 185, 129, 0.55)',
    activeSeatBg: 'rgba(28, 34, 32, 0.96)',
    activeSeatBorder: '#10b981',
  },
];

export const LIGHT_TABLE_THEMES = [
  {
    id: 'midnight',
    label: 'Midnight',
    swatch: 'linear-gradient(135deg, #27322a 0%, #19201c 60%, #111518 100%)',
    railBorder: '#8d897f',
    railShadow: 'inset 0 0 0 1px rgba(17,18,20,0.12), 0 10px 26px rgba(17,18,20,0.16)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #d9e1da 0%, #c6d0c8 62%, #b4c0b7 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(242, 244, 240, 0.56) 0%, rgba(208, 219, 210, 0.58) 68%, rgba(182, 196, 185, 0.52) 100%)',
    innerBorder: 'rgba(20, 62, 42, 0.28)',
    cardBackBg: 'repeating-linear-gradient(45deg, #cfd9d1 0px, #cfd9d1 4px, #bcc9bf 4px, #bcc9bf 8px)',
    cardBackBorder: '#476651',
    cardBackGlyph: '#1f3d29',
    accentRing: 'rgba(4, 120, 87, 0.55)',
    activeSeatBg: 'rgba(218, 236, 224, 0.98)',
    activeSeatBorder: '#047857',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatch: 'linear-gradient(135deg, #166534 0%, #0f4c28 55%, #072816 100%)',
    railBorder: '#8c7a66',
    railShadow: 'inset 0 0 0 2px rgba(120, 84, 36, 0.24), 0 10px 26px rgba(17,18,20,0.16)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #ccdccf 0%, #b5cbb9 62%, #9eb8a3 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(235, 242, 236, 0.5) 0%, rgba(192, 215, 197, 0.55) 70%, rgba(160, 188, 166, 0.5) 100%)',
    innerBorder: 'rgba(14, 72, 44, 0.3)',
    cardBackBg: 'repeating-linear-gradient(45deg, #e5cfcf 0px, #e5cfcf 4px, #d6b8b8 4px, #d6b8b8 8px)',
    cardBackBorder: '#881337',
    cardBackGlyph: '#7f1d1d',
    accentRing: 'rgba(6, 95, 70, 0.55)',
    activeSeatBg: 'rgba(212, 234, 220, 0.98)',
    activeSeatBorder: '#065f46',
  },
  {
    id: 'burgundy',
    label: 'Burgundy',
    swatch: 'linear-gradient(135deg, #7f1d1d 0%, #58121c 58%, #2a0a0f 100%)',
    railBorder: '#9b8386',
    railShadow: 'inset 0 0 0 2px rgba(146, 64, 14, 0.22), 0 10px 26px rgba(17,18,20,0.16)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #e4d6d7 0%, #d5c1c3 62%, #c4adb0 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(246, 239, 239, 0.56) 0%, rgba(224, 206, 208, 0.58) 70%, rgba(202, 180, 183, 0.52) 100%)',
    innerBorder: 'rgba(136, 19, 55, 0.26)',
    cardBackBg: 'repeating-linear-gradient(45deg, #d7d5cf 0px, #d7d5cf 4px, #c5c2bb 4px, #c5c2bb 8px)',
    cardBackBorder: '#475569',
    cardBackGlyph: '#1e293b',
    accentRing: 'rgba(180, 83, 9, 0.55)',
    activeSeatBg: 'rgba(238, 227, 204, 0.98)',
    activeSeatBorder: '#b45309',
  },
  {
    id: 'navy',
    label: 'Royal Navy',
    swatch: 'linear-gradient(135deg, #1e3a8a 0%, #172554 58%, #0b1120 100%)',
    railBorder: '#7c8794',
    railShadow: 'inset 0 0 0 1px rgba(17, 18, 20, 0.14), 0 10px 26px rgba(17,18,20,0.16)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #d4dde6 0%, #c0ccd8 62%, #acbac9 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(240, 244, 248, 0.58) 0%, rgba(202, 215, 228, 0.58) 70%, rgba(178, 195, 212, 0.52) 100%)',
    innerBorder: 'rgba(12, 74, 110, 0.28)',
    cardBackBg: 'repeating-linear-gradient(45deg, #ccd8e5 0px, #ccd8e5 4px, #b6c6d8 4px, #b6c6d8 8px)',
    cardBackBorder: '#0c4a6e',
    cardBackGlyph: '#0c4a6e',
    accentRing: 'rgba(3, 105, 161, 0.55)',
    activeSeatBg: 'rgba(216, 230, 242, 0.98)',
    activeSeatBorder: '#0369a1',
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    swatch: 'linear-gradient(135deg, #27272a 0%, #18181b 58%, #09090b 100%)',
    railBorder: '#8d897f',
    railShadow: 'inset 0 0 0 1px rgba(17, 18, 20, 0.14), 0 10px 26px rgba(17,18,20,0.16)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #dddad2 0%, #ccc8be 62%, #bbb6ab 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(244, 242, 236, 0.6) 0%, rgba(215, 211, 202, 0.56) 70%, rgba(193, 188, 178, 0.5) 100%)',
    innerBorder: 'rgba(17, 18, 20, 0.22)',
    cardBackBg: 'repeating-linear-gradient(45deg, #d7d4cc 0px, #d7d4cc 4px, #c4c0b6 4px, #c4c0b6 8px)',
    cardBackBorder: '#047857',
    cardBackGlyph: '#065f46',
    accentRing: 'rgba(4, 120, 87, 0.55)',
    activeSeatBg: 'rgba(218, 235, 224, 0.98)',
    activeSeatBorder: '#047857',
  },
];

export const DECK_STYLES = [
  { id: 'classic', label: 'Classic', desc: 'Crisp white card face' },
  { id: 'jumbo', label: 'Jumbo', desc: 'Big bold phone-friendly index' },
  { id: 'dark', label: 'Dark Matte', desc: 'Low-glare dark card face' },
];

export function getTableTheme(themeId, isLight = false) {
  const list = isLight ? LIGHT_TABLE_THEMES : TABLE_THEMES;
  return list.find((t) => t.id === themeId) || list[0];
}

export function getDeckStyle(deckId) {
  return DECK_STYLES.find((d) => d.id === deckId) || DECK_STYLES[0];
}

export function deckSuitColorClass(suit, suitColors = 2, deckStyle = 'classic') {
  if (deckStyle === 'dark') {
    if (suitColors === 4) {
      if (suit === 'h') return 'text-rose-400';
      if (suit === 'd') return 'text-sky-400';
      if (suit === 'c') return 'text-emerald-400';
      return 'text-slate-100';
    }
    return suit === 'h' || suit === 'd' ? 'text-rose-400' : 'text-slate-100';
  }
  if (suitColors === 4) {
    if (suit === 'h') return 'text-red-600';
    if (suit === 'd') return 'text-blue-600';
    if (suit === 'c') return 'text-emerald-700';
    return 'text-slate-900';
  }
  return suit === 'h' || suit === 'd' ? 'text-red-600' : 'text-slate-900';
}

const STORAGE_KEY = 'poker_table_appearance_v1';

export function loadTableAppearance() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { tableTheme: 'midnight', deckStyle: 'classic', tableAnimations: 'smooth' };
    const parsed = JSON.parse(raw);
    return {
      tableTheme: TABLE_THEMES.some((t) => t.id === parsed.tableTheme) ? parsed.tableTheme : 'midnight',
      deckStyle: DECK_STYLES.some((d) => d.id === parsed.deckStyle) ? parsed.deckStyle : 'classic',
      tableAnimations: parsed.tableAnimations === 'minimal' ? 'minimal' : 'smooth',
    };
  } catch {
    return { tableTheme: 'midnight', deckStyle: 'classic', tableAnimations: 'smooth' };
  }
}

export function saveTableAppearance(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}
