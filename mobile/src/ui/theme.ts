import { createContext, use } from 'react';

/** La misma forma que la app de YesBot (fondo profundo, tarjetas claras, números grandes), en verde: se nota la familia y no se confunden. */
export const brand = { gradient: ['#006C48', '#05432F', '#021F18'] as const, deep: '#021F18', vivid: '#00A86B', glow: '#6FF0BC', lime: '#D3F36B', sky: '#9AD8FF', sun: '#FFCC87' };

/** Colores para lo que va directo sobre el fondo. */
export const night = {
  ink: '#F6FFFA', muted: '#C2E3D4', line: 'rgba(255,255,255,0.15)', sunk: 'rgba(255,255,255,0.12)', card: '#FAFFFC', main: '#008557', onMain: '#FFFFFF',
  accent: '#7DF2C2', accentSoft: 'rgba(111,240,188,0.18)', good: '#7DF2C2', goodSoft: 'rgba(111,240,188,0.18)', bad: '#FFB9BD', badSoft: 'rgba(255,96,110,0.24)',
  warn: '#FFD398', warnSoft: 'rgba(255,204,135,0.18)', ghost: 'rgba(255,255,255,0.18)',
};
export type Theme = typeof night;
/** Colores para adentro de las tarjetas claras. */
export const paper: Theme = {
  ink: '#0E2A20', muted: '#546D62', line: '#E0EDE6', sunk: '#E8F3ED', card: '#FAFFFC', main: '#008557', onMain: '#FFFFFF',
  accent: '#00734B', accentSoft: '#D3F4E4', good: '#00734B', goodSoft: '#D3F4E4', bad: '#B3261E', badSoft: '#FFE3DF',
  warn: '#7E4A00', warnSoft: '#FFEBCB', ghost: '#D3E4DB',
};
/** Card cambia esto por `paper`: así un texto sabe solo sobre qué está. */
export const Surface = createContext<Theme>(night);
export const useTheme = () => use(Surface);
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 12, md: 16, lg: 24 };
