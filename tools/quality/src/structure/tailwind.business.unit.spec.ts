import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { TOKENS_FILE } from './design.js';
import { loadApp, type AppProject } from './project.js';
import { tailwindProblems } from './tailwind.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {},
    folders: {
      'renderer/src/design-system': { role: 'tokens', description: 'Os tokens do tema.' },
      'renderer/src/design-system/primitives': {
        role: 'primitive',
        description: 'O HTML e o estilo.',
      },
      'renderer/src/modules/*/components': { role: 'component', description: 'Os pedaços.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: ['react'], primitives: [] },
  },
  tools: {},
};

const PRIMITIVES = 'src/renderer/src/design-system/primitives';
const BOX = `${PRIMITIVES}/box.primitive.tsx`;
const TEXT = `${PRIMITIVES}/text.primitive.tsx`;

/** O tema do app: só os tokens declarados, sem a paleta padrão do Tailwind. */
const TOKENS: Readonly<Record<string, string>> = {
  [TOKENS_FILE]: "@import 'tailwindcss';\n@import './theme.css';\n",
  'src/renderer/src/design-system/theme.css':
    '@theme {\n  --color-*: initial;\n  --color-surface: #fff;\n  --color-ink: #111;\n}\n',
};

/** Dentro do repositório: o `@import 'tailwindcss'` do tokens.css resolve no node_modules da raiz. */
const FIXTURES = join(import.meta.dirname, '../../.quality');

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>): AppProject {
  // A mutação roda numa cópia do pacote sem o .quality: a pasta das fixtures nasce aqui.
  mkdirSync(FIXTURES, { recursive: true });
  const root = mkdtempSync(join(FIXTURES, 'fixture-tailwind-'));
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

function arbitrary(location: string, name: string) {
  return {
    code: 'IMAGO-S016',
    location,
    message: `Valor arbitrário na classe ${name}.`,
    hint: 'Use um token do tema (tokens.css, @theme): cores, espaços e tamanhos vêm de lá, nunca escritos à mão.',
  };
}

function unknown(location: string, name: string) {
  return {
    code: 'IMAGO-S017',
    location,
    message: `O Tailwind não gera a classe ${name} com os tokens do tema.`,
    hint: 'Corrija a classe, ou declare o token que falta em tokens.css (@theme).',
  };
}

function called(location: string) {
  return {
    code: 'IMAGO-S017',
    location,
    message: 'Classes montadas por uma chamada.',
    hint: 'Escreva as classes como texto (ou num mapa const de variantes): o Tailwind e a régua precisam lê-las sem rodar o código.',
  };
}

function offPalette(location: string, name: string) {
  return {
    code: 'IMAGO-S020',
    location,
    message: `A classe ${name} cria uma cor fora da paleta (degradê, transparência ou cor fixa).`,
    hint: 'Use as cores da paleta como estão: sem degradê, sem /opacidade e sem sombras com cor própria.',
  };
}

describe('tailwindProblems', () => {
  test('[TAILW-BUS-U01] classes that the theme generates, in every form of className, have no problem', async () => {
    const project = app({
      ...TOKENS,
      [BOX]: lines(
        'const tones = { plain: "bg-surface", strong: "text-ink" } as const;',
        'const sizes = ["p-2", "p-4"] satisfies string[];',
        'export function Box({ tone, size, on }: { tone: "plain"; size: 0; on: boolean }) {',
        '  return (',
        '    <div className="  flex\tgap-2 ">',
        '      <p className={"hover:bg-surface"} title="bg-red-500" />',
        '      <p className={`flex ${on ? "block" : "hidden"} ${tone}`} />',
        '      <p className={on && "underline"} />',
        '      <p className={tones[tone]} />',
        '      <p className={sizes[size]} />',
        '      <p className={3} hidden />',
        '      <p className />',
        '    </div>',
        '  );',
        '}',
      ),
    });
    expect(await tailwindProblems(project)).toStrictEqual([]);
  });

  test('[TAILW-BUS-U02] a class with an arbitrary value is reported once, brackets or parentheses', async () => {
    const project = app({
      ...TOKENS,
      [BOX]: lines(
        'export function Box() {',
        '  return <div className="flex p-[3px]">',
        '    <p className="bg-(--brand) data-[state=open]:flex nope-[1px]" />',
        '  </div>;',
        '}',
      ),
    });
    expect(await tailwindProblems(project)).toStrictEqual([
      arbitrary(`${BOX}:2`, 'p-[3px]'),
      arbitrary(`${BOX}:3`, 'bg-(--brand)'),
      arbitrary(`${BOX}:3`, 'data-[state=open]:flex'),
      arbitrary(`${BOX}:3`, 'nope-[1px]'),
    ]);
  });

  test('[TAILW-BUS-U03] a class outside the theme is reported: the default palette is gone, typos never existed', async () => {
    const project = app({
      ...TOKENS,
      [BOX]: lines(
        'export function Box() {',
        '  return <div className="bg-surface bg-red-500 text-ink felx" />;',
        '}',
      ),
    });
    expect(await tailwindProblems(project)).toStrictEqual([
      unknown(`${BOX}:2`, 'bg-red-500'),
      unknown(`${BOX}:2`, 'felx'),
    ]);
  });

  test('[TAILW-BUS-U04] the classes of templates, conditions and logical branches are read at their line', async () => {
    const project = app({
      ...TOKENS,
      [BOX]: lines(
        'export function Box({ on, extra }: { on: boolean; extra: string }) {',
        '  return <div',
        '    className={`flex ${extra}',
        '      bg-blue-500 ${on ? "block" : "p-[1px]"}`}',
        '  >',
        '    <p className={on ? "text-white" : "text-black"} />',
        '    <p className={(on && "bg-white") || "nope"} />',
        '  </div>;',
        '}',
      ),
    });
    expect(await tailwindProblems(project)).toStrictEqual([
      arbitrary(`${BOX}:4`, 'p-[1px]'),
      unknown(`${BOX}:3`, 'bg-blue-500'),
      unknown(`${BOX}:6`, 'text-white'),
      unknown(`${BOX}:6`, 'text-black'),
      unknown(`${BOX}:7`, 'bg-white'),
      unknown(`${BOX}:7`, 'nope'),
    ]);
  });

  test('[TAILW-BUS-U05] a const variant map or list is followed once, and reported where it is written', async () => {
    const project = app({
      ...TOKENS,
      [BOX]: lines(
        'const tones = {',
        '  plain: "bg-surface",',
        '  danger: "bg-red-500",',
        '} as const;',
        'const sizes = ["p-2", "w-[10px]"] satisfies readonly string[];',
        'const base = flag ? "flex" : base;',
        'export function Box({ tone, size }: { tone: "plain"; size: 0 }) {',
        '  const local = "text-gray-900";',
        '  return <div className={base}>',
        '    <p className={tones[tone]} />',
        '    <p className={`${tones.danger} ${sizes[size]}`} />',
        '    <p className={local} />',
        '    <p className={tone} />',
        '  </div>;',
        '}',
      ),
    });
    expect(await tailwindProblems(project)).toStrictEqual([
      arbitrary(`${BOX}:5`, 'w-[10px]'),
      unknown(`${BOX}:3`, 'bg-red-500'),
      unknown(`${BOX}:8`, 'text-gray-900'),
    ]);
  });

  test('[TAILW-BUS-U06] classes built by a call cannot be read, and are reported at the call', async () => {
    const project = app({
      ...TOKENS,
      [BOX]: lines(
        'const joined = ["flex", "bg-red-500"].join(" ");',
        'export function Box({ on }: { on: boolean }) {',
        '  return <div className={cx("bg-red-500", on && "p-[1px]")}>',
        '    <p className={on ? "flex" : clsx("x")} />',
        '    <p className={joined} />',
        '  </div>;',
        '}',
      ),
    });
    expect(await tailwindProblems(project)).toStrictEqual([
      called(`${BOX}:3`),
      called(`${BOX}:4`),
      called(`${BOX}:1`),
    ]);
  });

  test('[TAILW-BUS-U07] each primitive is reported in turn: arbitrary values, unknown classes, then calls', async () => {
    const project = app({
      ...TOKENS,
      [TEXT]: 'export const Text = () => <p className={cx("a")} />;\n',
      [BOX]:
        'export const Box = () => <div className={cx("a")}><p className="nope p-[1px]" /></div>;\n',
    });
    expect(await tailwindProblems(project)).toStrictEqual([
      arbitrary(`${BOX}:1`, 'p-[1px]'),
      unknown(`${BOX}:1`, 'nope'),
      called(`${BOX}:1`),
      called(`${TEXT}:1`),
    ]);
  });

  test('[TAILW-BUS-U08] only primitives are checked: other roles hold no className', async () => {
    const project = app({
      ...TOKENS,
      'src/renderer/src/modules/home/components/card.component.tsx':
        'export const CardComponent = () => <p className="bg-red-500 p-[1px]" />;\n',
    });
    expect(await tailwindProblems(project)).toStrictEqual([]);
  });

  test('[TAILW-BUS-U09] without primitives the theme is not even loaded, and without tokens nothing is checked', async () => {
    const withoutPrimitives = app({ [TOKENS_FILE]: "@import './missing.css';\n" });
    const withoutTokens = app({
      [BOX]: 'export const Box = () => <p className="bg-red-500 p-[1px]" />;\n',
    });
    expect(await tailwindProblems(withoutPrimitives)).toStrictEqual([]);
    expect(await tailwindProblems(withoutTokens)).toStrictEqual([]);
  });

  test('[TAILW-BUS-U10] a class whose CSS makes a color off the palette is reported: gradient, opacity, color function or hex', async () => {
    const project = app({
      ...TOKENS,
      'src/renderer/src/design-system/theme.css': lines(
        '@theme {',
        '  --color-*: initial;',
        '  --color-surface: #fff;',
        '  --color-ink: #111;',
        '  --shadow-glow: 0 0 2px #abcdef;',
        '  --shadow-soft: 0 0 1px hsl(0 0% 0%);',
        '}',
      ),
      [BOX]: lines(
        'export function Box() {',
        '  return <div className="text-ink bg-surface bg-transparent ring-1 ring-ink bg-linear-to-r">',
        '    <p className="from-surface to-ink" />',
        '    <p className="bg-surface/50 text-shadow-sm shadow-glow shadow-soft" />',
        '  </div>;',
        '}',
      ),
    });
    expect(await tailwindProblems(project)).toStrictEqual([
      offPalette(`${BOX}:2`, 'bg-linear-to-r'),
      offPalette(`${BOX}:3`, 'from-surface'),
      offPalette(`${BOX}:3`, 'to-ink'),
      offPalette(`${BOX}:4`, 'bg-surface/50'),
      offPalette(`${BOX}:4`, 'text-shadow-sm'),
      offPalette(`${BOX}:4`, 'shadow-glow'),
      offPalette(`${BOX}:4`, 'shadow-soft'),
    ]);
  });

  test('[TAILW-BUS-U11] in a primitive, the off-palette classes come after the unknown ones and before the calls', async () => {
    const project = app({
      ...TOKENS,
      [BOX]: lines(
        'export const Box = ({ on }: { on: boolean }) => (',
        '  <p className={on ? cx("bg-ink/10") : "bg-ink/10 bg-red-500 p-[1px]"} />',
        ');',
      ),
    });
    expect(await tailwindProblems(project)).toStrictEqual([
      arbitrary(`${BOX}:2`, 'p-[1px]'),
      unknown(`${BOX}:2`, 'bg-red-500'),
      offPalette(`${BOX}:2`, 'bg-ink/10'),
      called(`${BOX}:2`),
    ]);
  });
});
