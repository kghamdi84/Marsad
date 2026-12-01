/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Read from disk: Vitest empties CSS imports, `?raw` included.
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

/**
 * WCAG AA for every theme (ADR 0060), read from styles.css itself: text tokens at least 4.5:1 on canvas, surface
 * and elevated; status text at least 4.5:1 on its own soft pill; control borders (line-strong) and the focus ring
 * at least 3:1 on surface and elevated.
 */
function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`no ${selector} block`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--c-([a-z0-9-]+):\s*([^;]+);/g))
    out[m[1] as string] = (m[2] as string).trim();
  return out;
}

type Rgba = [number, number, number, number];
function parse(v: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const h = hex[1] as string;
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1) as Rgba;
  }
  const rgba = /^rgba\(([^)]+)\)$/.exec(v);
  if (rgba) return (rgba[1] as string).split(',').map((x) => Number(x.trim())) as Rgba;
  throw new Error(`unparsed colour ${v}`);
}
/** A colour over an opaque background. */
function over(fg: Rgba, bg: Rgba): Rgba {
  const a = fg[3];
  return [0, 1, 2]
    .map((i) => (fg[i] as number) * a + (bg[i] as number) * (1 - a))
    .concat(1) as Rgba;
}
function luminance(c: Rgba): number {
  const f = (x: number) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
function ratio(a: Rgba, b: Rgba): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

const THEMES = {
  'Navy dark': ":root,\n[data-theme='dark']",
  Black: "[data-theme='black']",
  Graphite: "[data-theme='graphite']",
  Daylight: "[data-theme='light']",
} as const;

describe('theme contrast (WCAG AA)', () => {
  for (const [name, selector] of Object.entries(THEMES)) {
    const t = block(selector);
    const c = (k: string) => parse(t[k] as string);
    const grounds = ['canvas', 'surface', 'elev'].map((k) => over(c(k), c('canvas')));

    it(`${name}: text and status colours are at least 4.5:1 on every ground`, () => {
      for (const k of ['ink', 'ink2', 'ink3', 'up', 'down', 'warn', 'crit', 'link'])
        for (const g of grounds) expect(ratio(c(k), g), `${k}`).toBeGreaterThanOrEqual(4.5);
    });

    it(`${name}: status text is at least 4.5:1 on its own soft pill`, () => {
      for (const k of ['up', 'down', 'warn', 'crit'])
        for (const g of grounds.slice(1))
          expect(ratio(c(k), over(c(`${k}-soft`), g)), `${k} on ${k}-soft`).toBeGreaterThanOrEqual(
            4.5,
          );
    });

    it(`${name}: the accent reads as text on every ground and its fill keeps its own text readable`, () => {
      for (const g of grounds) expect(ratio(c('accent'), g), 'accent').toBeGreaterThanOrEqual(4.5);
      expect(ratio(c('accent-ink'), c('accent')), 'accent-ink').toBeGreaterThanOrEqual(4.5);
      for (const g of grounds.slice(1))
        expect(
          ratio(c('accent'), over(c('accent-soft'), g)),
          'accent on accent-soft',
        ).toBeGreaterThanOrEqual(4.5);
    });

    it(`${name}: the floating tab bar's labels read on the bar`, () => {
      for (const k of ['ink2', 'accent'])
        expect(ratio(c(k), over(c('dock'), c('canvas'))), `${k} on dock`).toBeGreaterThanOrEqual(
          4.5,
        );
    });

    it(`${name}: control borders and the focus ring are at least 3:1`, () => {
      for (const g of grounds.slice(1)) {
        expect(ratio(over(c('line-strong'), g), g), 'line-strong').toBeGreaterThanOrEqual(3);
        expect(ratio(c('focus'), g), 'focus').toBeGreaterThanOrEqual(3);
      }
    });
  }
});
