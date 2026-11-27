import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { TOKENS_FILE } from './design.js';
import { paletteProblems } from './palette.js';
import { loadApp, type AppProject } from './project.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {},
    folders: {
      'renderer/src/design-system': { role: 'tokens', description: 'Os tokens do tema.' },
      'renderer/src/modules/*/components': { role: 'component', description: 'Os pedaços.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: ['react'], primitives: [] },
  },
  tools: {},
};

const COMPONENTS = 'src/renderer/src/modules/home/components';
const CARD = `${COMPONENTS}/card.component.tsx`;
const LIST = `${COMPONENTS}/list.component.tsx`;

const PALETTE_HINT =
  'Toda cor vem da paleta (tokens.css, @theme): use a classe do token (bg-surface, text-muted…) ou var(--color-…), nunca uma cor escrita à mão.';
const VARIANT_HINT =
  'Todo tema ([data-theme=…]) define exatamente os tokens de cor do @theme: nem um a menos, nem um a mais.';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'fixture-palette-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, MANIFEST);
}

function lines(...code: string[]): string {
  return `${code.join('\n')}\n`;
}

function notHex(line: number, name: string, value: string) {
  return {
    code: 'IMAGO-S020',
    location: `${TOKENS_FILE}:${String(line)}`,
    message: `A cor --color-${name} não é um hex (${value}).`,
    hint: 'Escreva cada cor da paleta como #rrggbb: uma forma só, sem transparência nem funções.',
  };
}

function variant(line: number, message: string) {
  return {
    code: 'IMAGO-S020',
    location: `${TOKENS_FILE}:${String(line)}`,
    message,
    hint: VARIANT_HINT,
  };
}

function stray(location: string, value: string) {
  return {
    code: 'IMAGO-S020',
    location,
    message: `Cor fora da paleta: ${value}.`,
    hint: PALETTE_HINT,
  };
}

describe('paletteProblems', () => {
  test('[PALETT-BUS-U01] a hex palette, themes with the same tokens and code using only palette hex have no problem', () => {
    const project = app({
      [TOKENS_FILE]: lines(
        "@import 'tailwindcss';",
        '@theme {',
        '  --color-*: initial;',
        '  --color-ink: #24201c;',
        '  --color-paper: #E2DDD8;',
        '  @keyframes pulse { 50% { opacity: 0.5; } }',
        '  --color-accent: #cfa75b;',
        '}',
        "[data-theme='dracula'] {",
        '  color-scheme: dark;',
        '  --color-ink: #f8f8f2;',
        '  --color-paper: #282a36;',
        '  --color-accent: #bd93f9;',
        '}',
        '[data-theme="latte"] { --color-ink: #4c4f69; --color-paper: #eff1f5; --color-accent: #8839ef; }',
        '[data-theme=mocha]{--color-ink:#cdd6f4;--color-paper:#1e1e2e;--color-accent:#cba6f7;}',
        "[data-theme='dracula'] .card { color: var(--color-ink); }",
        'body { background: var(--color-paper); color: #24201C; }',
      ),
      [CARD]: lines(
        "export const tones = ['#24201c', '#e2ddd8', '#BD93F9', 'var(--color-ink)', 'tricolor(1)'];",
        "export const other = ['#ab', 'x#12', '#1234567890', 2, /#abcdef/, null];",
        'export const label = `#cfa75b ${tones[0]} #f8f8f2`;',
        'export const text = <p>#123456 rgb(1 2 3)</p>;',
      ),
    });
    expect(paletteProblems(project)).toStrictEqual([]);
  });

  test('[PALETT-BUS-U02] a color token that is not #rrggbb is reported, in the @theme or in a theme', () => {
    const project = app({
      [TOKENS_FILE]: lines(
        '@theme {',
        '  --color-short: #111;',
        '  --color-alpha: #11223344;',
        '  --color-fn:  oklch(50% 0.1 20)  ;',
        '  --color-upper: #ABCDEF;',
        '  --color-pre: ##aabbcc;',
        '}',
        "[data-theme='dark'] {",
        '  --color-short: #222222;',
        '  --color-alpha: var(--color-upper);',
        '  --color-fn: #333333;',
        '  --color-upper: #444444;',
        '  --color-pre: #555555;',
        '}',
      ),
    });
    expect(paletteProblems(project)).toStrictEqual([
      notHex(2, 'short', '#111'),
      notHex(3, 'alpha', '#11223344'),
      notHex(4, 'fn', 'oklch(50% 0.1 20)'),
      notHex(6, 'pre', '##aabbcc'),
      notHex(10, 'alpha', 'var(--color-upper)'),
    ]);
  });

  test('[PALETT-BUS-U03] a theme missing a token of any @theme, or defining one the @theme lacks, is reported', () => {
    const project = app({
      [TOKENS_FILE]: lines(
        '@theme {',
        '  --color-ink: #24201c;',
        '  --color-paper: #e2ddd8;',
        '  --color-accent: #cfa75b;',
        '}',
        "[data-theme='dracula'] {",
        '  --color-ink: #f8f8f2;',
        '  --color-glow: #ff79c6;',
        '}',
        "[data-theme='nord'] { --color-ink: #2e3440; --color-paper: #eceff4; --color-accent: #88c0d0; }",
        ':root { --color-loose: #101010; }',
        '@theme inline { --color-mist: #303030; }',
        '[data-theme=solar]{--color-ink:#111111;--color-paper:#222222;--color-accent:#333333;}',
      ),
    });
    expect(paletteProblems(project)).toStrictEqual([
      variant(6, 'O tema dracula não define --color-paper.'),
      variant(6, 'O tema dracula não define --color-accent.'),
      variant(6, 'O tema dracula não define --color-mist.'),
      variant(8, 'O tema dracula define --color-glow, que não existe no @theme.'),
      variant(10, 'O tema nord não define --color-mist.'),
      variant(13, 'O tema solar não define --color-mist.'),
    ]);
  });

  test('[PALETT-BUS-U04] a theme declared twice is reported at its second block', () => {
    const project = app({
      [TOKENS_FILE]: lines(
        '@theme { --color-ink: #24201c; }',
        "[data-theme='dark'] { --color-ink: #000001; }",
        '[data-theme="dark"] { --color-ink: #000002; }',
        "[data-theme='light'] { --color-ink: #fffffe; }",
      ),
    });
    expect(paletteProblems(project)).toStrictEqual([
      variant(3, 'O tema dark aparece mais de uma vez.'),
    ]);
  });

  test('[PALETT-BUS-U05] a theme left open runs to the end of the tokens', () => {
    const project = app({
      [TOKENS_FILE]: lines(
        '@theme { --color-ink: #24201c; }',
        "[data-theme='dark'] {",
        '  --color-paper: #000001;',
      ),
    });
    expect(paletteProblems(project)).toStrictEqual([
      variant(2, 'O tema dark não define --color-ink.'),
      variant(3, 'O tema dark define --color-paper, que não existe no @theme.'),
    ]);
  });

  test('[PALETT-BUS-U06] outside the color declarations, the tokens write no color but palette hex', () => {
    const project = app({
      [TOKENS_FILE]: lines(
        '@theme {',
        '  --color-ink: #24201c;',
        '  --color-wide:',
        '    #e2ddd8;',
        '}',
        '/* #000000 nem no comentário */',
        'body { color: #24201c; background: #24201C; border-color: #fff; }',
        '.glow { box-shadow: 0 0 1px rgba(0, 0, 0, 0.5), 0 0 2px #abcdef; outline-color: color-mix(in oklab, red, blue); }',
        '.x { --color-bad: oklch(50% 0.1 20); }',
      ),
    });
    expect(paletteProblems(project)).toStrictEqual([
      notHex(9, 'bad', 'oklch(50% 0.1 20)'),
      stray(`${TOKENS_FILE}:6`, '#000000'),
      stray(`${TOKENS_FILE}:7`, '#fff'),
      stray(`${TOKENS_FILE}:8`, 'rgba(…)'),
      stray(`${TOKENS_FILE}:8`, '#abcdef'),
      stray(`${TOKENS_FILE}:8`, 'color-mix(…)'),
    ]);
  });

  test('[PALETT-BUS-U07] strings and templates of every source write no hex outside the palette and no color function', () => {
    const project = app({
      [TOKENS_FILE]: lines('@theme {', '  --color-ink: #24201c;', '}'),
      [CARD]: lines(
        "export const tones = ['#123456', '#fff', '#24201cff', 'rgb(0 0 0) #ABCDEF', 'COLOR-MIX(in srgb, red, blue)'];",
        'export const label = `a ${tones[0]} hsl(1 2 3)',
        '  #24201c oklch(1 2 3) color(srgb 1 1 1)`;',
      ),
      [LIST]: "export const list = 'lab(1 2 3)';\n",
    });
    expect(paletteProblems(project)).toStrictEqual([
      stray(`${CARD}:1`, '#123456'),
      stray(`${CARD}:1`, '#fff'),
      stray(`${CARD}:1`, '#24201cff'),
      stray(`${CARD}:1`, 'rgb(…)'),
      stray(`${CARD}:1`, '#ABCDEF'),
      stray(`${CARD}:1`, 'COLOR-MIX(…)'),
      stray(`${CARD}:2`, 'hsl(…)'),
      stray(`${CARD}:2`, 'oklch(…)'),
      stray(`${CARD}:2`, 'color(…)'),
      stray(`${LIST}:1`, 'lab(…)'),
    ]);
  });

  test('[PALETT-BUS-U08] without tokens there is no palette to check', () => {
    const project = app({ [CARD]: "export const tone = '#123456';\n" });
    expect(paletteProblems(project)).toStrictEqual([]);
  });
});
