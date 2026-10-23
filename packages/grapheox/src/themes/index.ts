import type { ThemeTokens } from '../core/types.js';
function theme(input: ThemeTokens): ThemeTokens { return Object.freeze({...input, palette: Object.freeze([...input.palette])}); }
export const light: ThemeTokens = theme({surface:'#ffffff', plotSurface:'#ffffff', foreground:'#253044', mutedForeground:'#64748b', grid:'#e2e8f0', focus:'#2563eb', palette:['#5475e7','#18a999','#e9a23b','#9a79d6'], fontFamily:'system-ui, sans-serif', fontSize:12});
export const dark: ThemeTokens = theme({surface:'#14181f', plotSurface:'#14181f', foreground:'#f2f4f8', mutedForeground:'#9ca3af', grid:'#333b48', focus:'#83a1ff', palette:['#83a1ff','#4dd4c5','#f0bc6d','#bb9bf4'], fontFamily:'system-ui, sans-serif', fontSize:12});
export const scientific: ThemeTokens = theme({surface:'#111c25', plotSurface:'#111c25', foreground:'#edf6fc', mutedForeground:'#aabcc7', grid:'#324653', focus:'#46d8d0', palette:['#46d8d0','#f3af70','#d886c9','#86bcda'], fontFamily:'system-ui, sans-serif', fontSize:12});
export const minimal: ThemeTokens = theme({surface:'#f7f8f9', plotSurface:'#f7f8f9', foreground:'#24282d', mutedForeground:'#7c858e', grid:'#e1e4e7', focus:'#393d43', palette:['#393d43','#858b92','#b8bdc2','#d4d9de'], fontFamily:'system-ui, sans-serif', fontSize:12});
export const builtInThemes: Readonly<Record<string, ThemeTokens>> = Object.freeze({light,dark,scientific,minimal});
export function validateTheme(tokens: ThemeTokens): void {
  for (const key of ['surface','plotSurface','foreground','mutedForeground','grid','focus','fontFamily'] as const) {
    if (typeof tokens[key] !== 'string' || !tokens[key].trim()) throw new TypeError(`Invalid theme token ${key}`);
  }
  if (!Number.isFinite(tokens.fontSize) || tokens.fontSize <= 0) throw new RangeError('fontSize must be positive');
  if (!Array.isArray(tokens.palette) || tokens.palette.length < 1 || tokens.palette.some(color => typeof color !== 'string' || !color.trim())) throw new TypeError('Theme palette must be nonempty');
}
