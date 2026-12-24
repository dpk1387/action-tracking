// Shared visual appearance presets for poker tables across Action Tracker,
// Play Bots, Private Club Multiplayer, TV/Spectator broadcasts, and Replayers.
// Preserves all existing theme IDs while adding rich felt themes and live sync.

import { useEffect, useState } from 'react';

export const TABLE_THEMES = [
  {
    id: 'classic_green',
    label: 'Classic Green',
    swatch: 'linear-gradient(135deg, #1f7a3f 0%, #14532d 58%, #0a2e18 100%)',
    railBorder: '#5f432c',
    railShadow: 'inset 0 0 0 2px rgba(217, 179, 108, 0.28), 0 20px 44px rgba(0,0,0,0.52)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #1b6b38 0%, #114725 60%, #092614 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(34, 139, 72, 0.62) 0%, rgba(16, 82, 41, 0.48) 70%, rgba(7, 36, 18, 0.28) 100%)',
    innerBorder: 'rgba(232, 196, 118, 0.34)',
    cardBackBg: 'repeating-linear-gradient(45deg, #7f1d1d 0px, #7f1d1d 4px, #991b1b 4px, #991b1b 8px)',
    cardBackBorder: '#d6a45b',
    cardBackGlyph: '#fde68a',
    accentRing: 'rgba(52, 211, 153, 0.55)',
    activeSeatBg: 'rgba(18, 66, 36, 0.96)',
    activeSeatBorder: '#4ade80',
  },
  {
    id: 'casino_blue',
    label: 'Casino Blue',
    swatch: 'linear-gradient(135deg, #1d5ca8 0%, #143f78 58%, #0a1f3d 100%)',
    railBorder: '#475569',
    railShadow: 'inset 0 0 0 2px rgba(147, 197, 253, 0.26), 0 20px 44px rgba(0,0,0,0.52)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #1c579e 0%, #103869 62%, #081c36 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(37, 116, 209, 0.48) 0%, rgba(17, 62, 117, 0.5) 70%, rgba(8, 28, 56, 0.3) 100%)',
    innerBorder: 'rgba(147, 197, 253, 0.32)',
    cardBackBg: 'repeating-linear-gradient(45deg, #1e3a5f 0px, #1e3a5f 4px, #2b5485 4px, #2b5485 8px)',
    cardBackBorder: '#93c5fd',
    cardBackGlyph: '#dbeafe',
    accentRing: 'rgba(96, 165, 250, 0.6)',
    activeSeatBg: 'rgba(16, 48, 88, 0.96)',
    activeSeatBorder: '#60a5fa',
  },
  {
    id: 'midnight_black',
    label: 'Midnight Black',
    swatch: 'linear-gradient(135deg, #27272c 0%, #141418 58%, #060608 100%)',
    railBorder: '#3f3f46',
    railShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.14), 0 22px 48px rgba(0,0,0,0.68)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #1d1e22 0%, #101114 62%, #050507 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(42, 44, 52, 0.58) 0%, rgba(18, 19, 23, 0.52) 70%, rgba(6, 6, 8, 0.34) 100%)',
    innerBorder: 'rgba(212, 175, 55, 0.28)',
    cardBackBg: 'repeating-linear-gradient(45deg, #161619 0px, #161619 4px, #24242a 4px, #24242a 8px)',
    cardBackBorder: '#d4af37',
    cardBackGlyph: '#fde68a',
    accentRing: 'rgba(212, 175, 55, 0.55)',
    activeSeatBg: 'rgba(26, 26, 30, 0.98)',
    activeSeatBorder: '#facc15',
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
    id: 'midnight',
    label: 'Midnight Pine',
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
    id: 'teal',
    label: 'WSOP Teal',
    swatch: 'linear-gradient(135deg, #0f766e 0%, #115e59 58%, #042f2e 100%)',
    railBorder: '#334155',
    railShadow: 'inset 0 0 0 2px rgba(94, 234, 212, 0.24), 0 20px 44px rgba(0,0,0,0.52)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #0e6b64 0%, #0a423f 62%, #042422 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(20, 184, 166, 0.34) 0%, rgba(15, 118, 110, 0.46) 70%, rgba(4, 47, 46, 0.28) 100%)',
    innerBorder: 'rgba(94, 234, 212, 0.30)',
    cardBackBg: 'repeating-linear-gradient(45deg, #134e4a 0px, #134e4a 4px, #0f766e 4px, #0f766e 8px)',
    cardBackBorder: '#5eead4',
    cardBackGlyph: '#ccfbf1',
    accentRing: 'rgba(45, 212, 191, 0.55)',
    activeSeatBg: 'rgba(12, 68, 64, 0.96)',
    activeSeatBorder: '#2dd4bf',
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
    id: 'crimson',
    label: 'Crimson Red',
    swatch: 'linear-gradient(135deg, #991b1b 0%, #6e1111 58%, #340808 100%)',
    railBorder: '#4b2a1e',
    railShadow: 'inset 0 0 0 2px rgba(251, 191, 36, 0.26), 0 20px 44px rgba(0,0,0,0.55)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #8c1a1a 0%, #520d0d 62%, #290606 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(185, 28, 28, 0.46) 0%, rgba(102, 16, 16, 0.5) 70%, rgba(44, 6, 6, 0.3) 100%)',
    innerBorder: 'rgba(252, 211, 77, 0.30)',
    cardBackBg: 'repeating-linear-gradient(45deg, #3b0d0d 0px, #3b0d0d 4px, #5c1414 4px, #5c1414 8px)',
    cardBackBorder: '#fbbf24',
    cardBackGlyph: '#fef08a',
    accentRing: 'rgba(248, 113, 113, 0.55)',
    activeSeatBg: 'rgba(84, 18, 18, 0.96)',
    activeSeatBorder: '#f87171',
  },
  {
    id: 'purple',
    label: 'Royal Purple',
    swatch: 'linear-gradient(135deg, #6b21a8 0%, #4c1d75 58%, #210b36 100%)',
    railBorder: '#524066',
    railShadow: 'inset 0 0 0 2px rgba(233, 213, 255, 0.24), 0 20px 44px rgba(0,0,0,0.55)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #581c87 0%, #361057 62%, #190729 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(126, 34, 206, 0.42) 0%, rgba(67, 20, 108, 0.5) 70%, rgba(28, 9, 46, 0.3) 100%)',
    innerBorder: 'rgba(216, 180, 254, 0.30)',
    cardBackBg: 'repeating-linear-gradient(45deg, #3b0764 0px, #3b0764 4px, #581c87 4px, #581c87 8px)',
    cardBackBorder: '#d8b4fe',
    cardBackGlyph: '#f3e8ff',
    accentRing: 'rgba(192, 132, 252, 0.55)',
    activeSeatBg: 'rgba(62, 20, 96, 0.96)',
    activeSeatBorder: '#c084fc',
  },
  {
    id: 'mahogany',
    label: 'Espresso Gold',
    swatch: 'linear-gradient(135deg, #6b4226 0%, #442815 58%, #1e1108 100%)',
    railBorder: '#7c5332',
    railShadow: 'inset 0 0 0 2px rgba(251, 191, 36, 0.28), 0 20px 44px rgba(0,0,0,0.55)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #5c381f 0%, #382010 62%, #1a0e06 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(146, 94, 48, 0.44) 0%, rgba(74, 44, 22, 0.5) 70%, rgba(28, 16, 8, 0.3) 100%)',
    innerBorder: 'rgba(251, 191, 36, 0.34)',
    cardBackBg: 'repeating-linear-gradient(45deg, #3e2715 0px, #3e2715 4px, #57361d 4px, #57361d 8px)',
    cardBackBorder: '#f59e0b',
    cardBackGlyph: '#fde68a',
    accentRing: 'rgba(245, 158, 11, 0.55)',
    activeSeatBg: 'rgba(68, 40, 20, 0.96)',
    activeSeatBorder: '#fbbf24',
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
    id: 'classic_green',
    label: 'Classic Green',
    swatch: 'linear-gradient(135deg, #1f7a3f 0%, #14532d 58%, #0a2e18 100%)',
    railBorder: '#8c7258',
    railShadow: 'inset 0 0 0 2px rgba(120, 84, 36, 0.22), 0 10px 26px rgba(17,18,20,0.16)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #c9decb 0%, #b1ccb5 62%, #98b89d 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(232, 244, 234, 0.48) 0%, rgba(182, 212, 187, 0.56) 70%, rgba(149, 184, 156, 0.52) 100%)',
    innerBorder: 'rgba(20, 83, 45, 0.30)',
    cardBackBg: 'repeating-linear-gradient(45deg, #e5cfcf 0px, #e5cfcf 4px, #d6b8b8 4px, #d6b8b8 8px)',
    cardBackBorder: '#881337',
    cardBackGlyph: '#7f1d1d',
    accentRing: 'rgba(22, 101, 52, 0.55)',
    activeSeatBg: 'rgba(212, 236, 219, 0.98)',
    activeSeatBorder: '#15803d',
  },
  {
    id: 'casino_blue',
    label: 'Casino Blue',
    swatch: 'linear-gradient(135deg, #1d5ca8 0%, #143f78 58%, #0a1f3d 100%)',
    railBorder: '#7a8a9c',
    railShadow: 'inset 0 0 0 2px rgba(29, 92, 168, 0.20), 0 10px 26px rgba(17,18,20,0.16)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #cfe0f2 0%, #b6cee8 62%, #9ebad9 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(236, 244, 252, 0.52) 0%, rgba(188, 213, 238, 0.56) 70%, rgba(158, 189, 222, 0.52) 100%)',
    innerBorder: 'rgba(29, 78, 216, 0.26)',
    cardBackBg: 'repeating-linear-gradient(45deg, #c9d9eb 0px, #c9d9eb 4px, #b1c6de 4px, #b1c6de 8px)',
    cardBackBorder: '#1d4ed8',
    cardBackGlyph: '#1e3a8a',
    accentRing: 'rgba(29, 78, 216, 0.55)',
    activeSeatBg: 'rgba(214, 231, 248, 0.98)',
    activeSeatBorder: '#1d4ed8',
  },
  {
    id: 'midnight_black',
    label: 'Midnight Black',
    swatch: 'linear-gradient(135deg, #27272c 0%, #141418 58%, #060608 100%)',
    railBorder: '#71717a',
    railShadow: 'inset 0 0 0 1px rgba(17, 18, 20, 0.20), 0 12px 28px rgba(17,18,20,0.20)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #d4d4d8 0%, #bfbFC6 62%, #a8a8b0 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(244, 244, 245, 0.52) 0%, rgba(204, 204, 212, 0.56) 70%, rgba(176, 176, 186, 0.52) 100%)',
    innerBorder: 'rgba(39, 39, 42, 0.26)',
    cardBackBg: 'repeating-linear-gradient(45deg, #d4d4d8 0px, #d4d4d8 4px, #bcbcc4 4px, #bcbcc4 8px)',
    cardBackBorder: '#27272a',
    cardBackGlyph: '#18181b',
    accentRing: 'rgba(161, 98, 7, 0.55)',
    activeSeatBg: 'rgba(232, 232, 236, 0.98)',
    activeSeatBorder: '#a16207',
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
    id: 'midnight',
    label: 'Midnight Pine',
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
    id: 'teal',
    label: 'WSOP Teal',
    swatch: 'linear-gradient(135deg, #0f766e 0%, #115e59 58%, #042f2e 100%)',
    railBorder: '#6e8c89',
    railShadow: 'inset 0 0 0 2px rgba(15, 118, 110, 0.22), 0 10px 26px rgba(17,18,20,0.16)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #cde2df 0%, #b3d3cf 62%, #97c0bb 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(235, 246, 244, 0.52) 0%, rgba(184, 219, 214, 0.56) 70%, rgba(154, 197, 192, 0.52) 100%)',
    innerBorder: 'rgba(15, 118, 110, 0.28)',
    cardBackBg: 'repeating-linear-gradient(45deg, #c8dfdc 0px, #c8dfdc 4px, #b2d1cc 4px, #b2d1cc 8px)',
    cardBackBorder: '#0f766e',
    cardBackGlyph: '#115e59',
    accentRing: 'rgba(13, 148, 136, 0.55)',
    activeSeatBg: 'rgba(210, 238, 234, 0.98)',
    activeSeatBorder: '#0d9488',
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
    id: 'crimson',
    label: 'Crimson Red',
    swatch: 'linear-gradient(135deg, #991b1b 0%, #6e1111 58%, #340808 100%)',
    railBorder: '#a3827e',
    railShadow: 'inset 0 0 0 2px rgba(153, 27, 27, 0.22), 0 10px 26px rgba(17,18,20,0.16)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #ebd4d4 0%, #dcbebe 62%, #cca6a6 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(250, 239, 239, 0.54) 0%, rgba(232, 205, 205, 0.58) 70%, rgba(212, 178, 178, 0.52) 100%)',
    innerBorder: 'rgba(153, 27, 27, 0.26)',
    cardBackBg: 'repeating-linear-gradient(45deg, #e8cccc 0px, #e8cccc 4px, #dab6b6 4px, #dab6b6 8px)',
    cardBackBorder: '#991b1b',
    cardBackGlyph: '#7f1d1d',
    accentRing: 'rgba(185, 28, 28, 0.55)',
    activeSeatBg: 'rgba(246, 222, 222, 0.98)',
    activeSeatBorder: '#b91c1c',
  },
  {
    id: 'purple',
    label: 'Royal Purple',
    swatch: 'linear-gradient(135deg, #6b21a8 0%, #4c1d75 58%, #210b36 100%)',
    railBorder: '#9587a6',
    railShadow: 'inset 0 0 0 2px rgba(107, 33, 168, 0.22), 0 10px 26px rgba(17,18,20,0.16)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #dfd4eb 0%, #cebde0 62%, #bba6d1 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(246, 240, 252, 0.54) 0%, rgba(218, 202, 235, 0.58) 70%, rgba(196, 175, 219, 0.52) 100%)',
    innerBorder: 'rgba(107, 33, 168, 0.26)',
    cardBackBg: 'repeating-linear-gradient(45deg, #dcd0e8 0px, #dcd0e8 4px, #cab9db 4px, #cab9db 8px)',
    cardBackBorder: '#6b21a8',
    cardBackGlyph: '#581c87',
    accentRing: 'rgba(126, 34, 206, 0.55)',
    activeSeatBg: 'rgba(232, 220, 246, 0.98)',
    activeSeatBorder: '#7e22ce',
  },
  {
    id: 'mahogany',
    label: 'Espresso Gold',
    swatch: 'linear-gradient(135deg, #6b4226 0%, #442815 58%, #1e1108 100%)',
    railBorder: '#9e846a',
    railShadow: 'inset 0 0 0 2px rgba(146, 64, 14, 0.24), 0 10px 26px rgba(17,18,20,0.16)',
    outerBg: 'radial-gradient(ellipse at 50% 42%, #e6dacb 0%, #d4c4b0 62%, #c2ae96 100%)',
    innerFelt: 'radial-gradient(ellipse at 50% 46%, rgba(248, 242, 234, 0.54) 0%, rgba(226, 210, 190, 0.58) 70%, rgba(206, 186, 162, 0.52) 100%)',
    innerBorder: 'rgba(146, 64, 14, 0.26)',
    cardBackBg: 'repeating-linear-gradient(45deg, #e0d3c3 0px, #e0d3c3 4px, #cfbeaa 4px, #cfbeaa 8px)',
    cardBackBorder: '#92400e',
    cardBackGlyph: '#78350f',
    accentRing: 'rgba(180, 83, 9, 0.55)',
    activeSeatBg: 'rgba(242, 230, 210, 0.98)',
    activeSeatBorder: '#b45309',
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
  if (suit === 'r') return deckStyle === 'dark' ? 'text-rose-400' : 'text-red-600';
  if (suit === 'b') return deckStyle === 'dark' ? 'text-slate-100' : 'text-slate-900';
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
const listeners = new Set();

export function subscribeTableAppearance(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function loadTableAppearance() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { tableTheme: 'classic_green', deckStyle: 'classic', tableAnimations: 'smooth' };
    const parsed = JSON.parse(raw);
    return {
      tableTheme: TABLE_THEMES.some((t) => t.id === parsed.tableTheme) ? parsed.tableTheme : 'classic_green',
      deckStyle: DECK_STYLES.some((d) => d.id === parsed.deckStyle) ? parsed.deckStyle : 'classic',
      tableAnimations: parsed.tableAnimations === 'minimal' ? 'minimal' : 'smooth',
    };
  } catch {
    return { tableTheme: 'classic_green', deckStyle: 'classic', tableAnimations: 'smooth' };
  }
}

export function saveTableAppearance(next) {
  try {
    const merged = {
      ...loadTableAppearance(),
      ...next,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    listeners.forEach((fn) => {
      try { fn(merged); } catch { /* ignore */ }
    });
    return merged;
  } catch {
    return next;
  }
}

export function useTableAppearance() {
  const [appearance, setAppearance] = useState(() => loadTableAppearance());

  useEffect(() => {
    const unsub = subscribeTableAppearance((next) => setAppearance(next));
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setAppearance(loadTableAppearance());
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsub();
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const updateAppearance = (patch) => {
    const saved = saveTableAppearance(patch);
    setAppearance(saved);
  };

  return [appearance, updateAppearance];
}
