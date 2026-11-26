import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { designProblems, TOKENS_FILE } from './design.js';
import { loadApp, type AppProject } from './project.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: { 'src/renderer/src/main.tsx': 'A entrada do renderer.' },
    folders: {
      'shared/kernel': { role: 'kernel', description: 'O que todo processo usa.' },
      'renderer/src/assets': { role: 'asset', description: 'As imagens do renderer.' },
      'renderer/src/design-system': { role: 'tokens', description: 'Os tokens do tema.' },
      'renderer/src/design-system/primitives': {
        role: 'primitive',
        description: 'O HTML e o estilo.',
      },
      'renderer/src/design-system/patterns': {
        role: 'pattern',
        description: 'As composições de primitives.',
      },
      'renderer/src/modules/*/views': { role: 'view', description: 'As telas do módulo.' },
      'renderer/src/modules/*/components': { role: 'component', description: 'Os pedaços.' },
      'renderer/src/modules/*/hooks': { role: 'hook', description: 'Os hooks do módulo.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: ['react'], primitives: [] },
  },
  tools: {},
};

const ENTRY = 'src/renderer/src/main.tsx';
const KERNEL = 'src/shared/kernel/clock.ts';
const PRIMITIVE = 'src/renderer/src/design-system/primitives/stack.primitive.tsx';
const PATTERN = 'src/renderer/src/design-system/patterns/empty-state.pattern.tsx';
const VIEW = 'src/renderer/src/modules/home/views/welcome.view.tsx';
const COMPONENT = 'src/renderer/src/modules/home/components/card.component.tsx';
const HOOK = 'src/renderer/src/modules/home/hooks/use-card.hook.ts';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'imago-design-'));
  roots.push(root);
  Object.entries({ [TOKENS_FILE]: "@import 'tailwindcss';\n", ...files }).forEach(
    ([path, code]) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), code);
    },
  );
  return loadApp(root, MANIFEST);
}

function lines(...code: string[]): string {
  return `${code.join('\n')}\n`;
}

const PRIMITIVES_HINT =
  'HTML e estilo só nas primitives (design-system/primitives): use uma primitive (Stack, Text, Image…) ou um pattern, ou crie a primitive que falta.';
const RENDER_HINT =
  'O render só transforma props e estado: leia isso num efeito (useEffect) ou num handler de evento, ou num hook.';

function markup(location: string, what: string) {
  return {
    code: 'IMAGO-S014',
    location,
    message: `${what} fora de uma primitive.`,
    hint: PRIMITIVES_HINT,
  };
}

function composerSheet(location: string, specifier: string) {
  return {
    code: 'IMAGO-S014',
    location,
    message: `O CSS ${specifier} importado fora da entrada.`,
    hint: 'O único CSS é src/renderer/src/design-system/tokens.css, importado pela entrada do renderer.',
  };
}

function stylesheet(location: string) {
  return {
    code: 'IMAGO-S015',
    location,
    message: 'Um CSS além do tokens.css.',
    hint: 'Cores, fontes e estilos de base vão em src/renderer/src/design-system/tokens.css (@theme, @layer base); o resto é className numa primitive.',
  };
}

function impure(location: string, what: string) {
  return { code: 'IMAGO-S018', location, message: `${what} no render.`, hint: RENDER_HINT };
}

describe('designProblems', () => {
  test('[DESIGN-BUS-U01] composers built from primitives, styled primitives and pure renders have no problem', () => {
    const project = app({
      [ENTRY]: lines(
        "import './design-system/tokens.css';",
        'export const page = <div className="p-4" style={{}}>{Date.now()}{window.name}</div>;',
      ),
      'src/renderer/src/assets/logo.svg': '<svg />\n',
      [KERNEL]: 'export const now = Date.now() + window.length + new Date().getTime();\n',
      'src/shared/kernel/layout.tsx': 'export const box = <div className="p-4" style={{}} />;\n',
      [HOOK]: lines(
        'export function useCard() {',
        '  return [Date.now(), Math.random(), window.name, fetch, new Date()];',
        '}',
      ),
      [PRIMITIVE]: lines(
        'export function Stack({ gap }: { gap: string }) {',
        '  return <section className={gap}><style>{gap}</style><svg:rect /></section>;',
        '}',
      ),
      [PATTERN]: lines(
        "import { Stack } from '../primitives/stack.primitive';",
        'export function EmptyState() {',
        '  return <Stack gap="2" id="empty" xlink:href="#a"><Ui.Box /></Stack>;',
        '}',
      ),
      [VIEW]: lines(
        'export function WelcomeView({ items }: { items: number[] }) {',
        '  const total = Math.max(...items) + Date.parse("2020") + new Map().size;',
        '  return <><Stack gap={String(total)} /></>;',
        '}',
      ),
    });
    expect(designProblems(project)).toStrictEqual([]);
  });

  test('[DESIGN-BUS-U02] every CSS other than the tokens is reported, wherever it lives', () => {
    const project = app({
      'src/renderer/src/assets/main.css': 'body {}\n',
      'src/renderer/src/design-system/extra.css': 'a {}\n',
      'src/renderer/src/assets/wavy-lines.svg': '<svg />\n',
      'src/styles.css': 'b {}\n',
    });
    expect(designProblems(project)).toStrictEqual([
      stylesheet('src/renderer/src/assets/main.css'),
      stylesheet('src/renderer/src/design-system/extra.css'),
      stylesheet('src/styles.css'),
    ]);
  });

  test('[DESIGN-BUS-U03] an HTML element in a composer is reported once, at its opening tag', () => {
    const project = app({
      [VIEW]: lines(
        'export function WelcomeView() {',
        '  return (',
        '    <Stack gap="2">',
        '      <p>texto</p>',
        '      <Ui.Box />',
        '      <img />',
        '    </Stack>',
        '  );',
        '}',
      ),
    });
    expect(designProblems(project)).toStrictEqual([
      markup(`${VIEW}:4`, 'o elemento <p>'),
      markup(`${VIEW}:6`, 'o elemento <img>'),
    ]);
  });

  test('[DESIGN-BUS-U04] className and style in a composer are reported, the other attributes are not', () => {
    const project = app({
      [COMPONENT]: lines(
        'export function CardComponent() {',
        '  return <Stack gap="2" className="p-4" id="card" style={{ color: "red" }} />;',
        '}',
      ),
    });
    expect(designProblems(project)).toStrictEqual([
      markup(`${COMPONENT}:2`, 'o atributo className'),
      markup(`${COMPONENT}:2`, 'o atributo style'),
    ]);
  });

  test('[DESIGN-BUS-U05] views, components, patterns and hooks import no CSS and write no HTML', () => {
    const project = app({
      [VIEW]: "import './welcome.css';\nexport const a = <b />;\n",
      [COMPONENT]: "import styles from '../card.css';\nexport const b = <i />;\n",
      [PATTERN]: "import 'pkg/theme.css';\nexport const c = <u />;\n",
      [HOOK]: "import './use-card.css';\nimport './use-card.ts';\nexport const d = 1;\n",
    });
    expect(designProblems(project)).toStrictEqual([
      markup(`${PATTERN}:2`, 'o elemento <u>'),
      composerSheet(`${PATTERN}:1`, 'pkg/theme.css'),
      markup(`${COMPONENT}:2`, 'o elemento <i>'),
      composerSheet(`${COMPONENT}:1`, '../card.css'),
      composerSheet(`${HOOK}:1`, './use-card.css'),
      markup(`${VIEW}:2`, 'o elemento <b>'),
      composerSheet(`${VIEW}:1`, './welcome.css'),
    ]);
  });

  test('[DESIGN-BUS-U06] a primitive writes HTML with className, but no style attribute and no CSS import', () => {
    const project = app({
      [PRIMITIVE]: lines(
        "import './stack.css';",
        "import { cx } from './cx';",
        'export function Stack() {',
        '  return <div className="flex" style={{ gap: 4 }}><style>{"a {}"}</style></div>;',
        '}',
      ),
    });
    expect(designProblems(project)).toStrictEqual([
      {
        code: 'IMAGO-S014',
        location: `${PRIMITIVE}:4`,
        message: 'O atributo style numa primitive.',
        hint: 'Estilo é só className, com as classes do Tailwind (e os tokens do tema).',
      },
      {
        code: 'IMAGO-S014',
        location: `${PRIMITIVE}:1`,
        message: 'O CSS ./stack.css importado numa primitive.',
        hint: 'Estilo é só className; o que vale para o app inteiro mora em src/renderer/src/design-system/tokens.css.',
      },
    ]);
  });

  test('[DESIGN-BUS-U07] the render reads no clock, no randomness, no new Date and no Date()', () => {
    const project = app({
      [COMPONENT]: lines(
        'export function CardComponent() {',
        '  const a = Date.now();',
        '  const b = Math.random();',
        '  const c = performance.now();',
        '  const d = crypto.randomUUID();',
        '  const e = new Date();',
        '  const f = new Date(0);',
        '  const g = [Date.parse("x"), Math.max(1), crypto.subtle, new Map(), Date.now];',
        '  const h = Date();',
        '  return <Stack gap={String([a, b, c, d, e, f, g, h])} />;',
        '}',
      ),
    });
    expect(designProblems(project)).toStrictEqual([
      impure(`${COMPONENT}:2`, 'Date.now()'),
      impure(`${COMPONENT}:3`, 'Math.random()'),
      impure(`${COMPONENT}:4`, 'performance.now()'),
      impure(`${COMPONENT}:5`, 'crypto.randomUUID()'),
      impure(`${COMPONENT}:6`, 'new Date()'),
      impure(`${COMPONENT}:7`, 'new Date()'),
      impure(`${COMPONENT}:9`, 'Date()'),
    ]);
  });

  test('[DESIGN-BUS-U08] the render reads no browser global, network, storage or timer', () => {
    const project = app({
      [VIEW]: lines(
        'export function WelcomeView() {',
        '  const a = [window.innerWidth, document.title, navigator.language];',
        '  const b = [localStorage.getItem("a"), sessionStorage.length];',
        '  const c = [fetch("/x"), setTimeout(go), setInterval(go)];',
        '  const d = [location.href, history.length, props.window];',
        '  return <Stack gap={String([a, b, c, d])} />;',
        '}',
      ),
    });
    expect(designProblems(project)).toStrictEqual([
      impure(`${VIEW}:2`, 'window'),
      impure(`${VIEW}:2`, 'document'),
      impure(`${VIEW}:2`, 'navigator'),
      impure(`${VIEW}:3`, 'localStorage'),
      impure(`${VIEW}:3`, 'sessionStorage'),
      impure(`${VIEW}:4`, 'fetch'),
      impure(`${VIEW}:4`, 'setTimeout'),
      impure(`${VIEW}:4`, 'setInterval'),
    ]);
  });

  test('[DESIGN-BUS-U09] effects and event handlers may read them, anywhere inside their function', () => {
    const project = app({
      [VIEW]: lines(
        "import { useEffect, useLayoutEffect } from 'react';",
        'export function WelcomeView() {',
        '  useEffect(() => {',
        '    const tick = () => Date.now() + window.innerWidth;',
        '    setTimeout(tick, Math.random());',
        '  }, []);',
        '  useLayoutEffect(function measure() {',
        '    document.title = String(new Date());',
        '  });',
        '  return (',
        '    <Stack',
        '      onClick={() => localStorage.setItem("a", String(performance.now()))}',
        '      onKeyDown={function press() { fetch(String(crypto.randomUUID())); }}',
        '    />',
        '  );',
        '}',
      ),
    });
    expect(designProblems(project)).toStrictEqual([]);
  });

  test('[DESIGN-BUS-U10] other callbacks, non-event attributes and values computed for a handler are still the render', () => {
    const project = app({
      [VIEW]: lines(
        "import { useEffect, useMemo } from 'react';",
        'export function WelcomeView({ items }: { items: number[] }) {',
        '  const a = useMemo(() => Date.now(), []);',
        '  const b = items.map(() => window.innerWidth);',
        '  useEffect(track(Math.random()));',
        '  return (',
        '    <Stack',
        '      render={() => document.title}',
        '      once={() => navigator.language}',
        '      addonAfter={() => performance.now()}',
        '      onClick={go(crypto.randomUUID())}',
        '    >',
        '      {() => new Date()}',
        '    </Stack>',
        '  );',
        '}',
      ),
    });
    expect(designProblems(project)).toStrictEqual([
      impure(`${VIEW}:3`, 'Date.now()'),
      impure(`${VIEW}:5`, 'Math.random()'),
      impure(`${VIEW}:10`, 'performance.now()'),
      impure(`${VIEW}:11`, 'crypto.randomUUID()'),
      impure(`${VIEW}:13`, 'new Date()'),
      impure(`${VIEW}:4`, 'window'),
      impure(`${VIEW}:8`, 'document'),
      impure(`${VIEW}:9`, 'navigator'),
    ]);
  });

  test('[DESIGN-BUS-U11] the pure render is required of views, components, patterns and primitives only', () => {
    const project = app({
      [VIEW]: 'export const a = Date.now();\n',
      [COMPONENT]: 'export const b = Date.now();\n',
      [PATTERN]: 'export const c = Date.now();\n',
      [PRIMITIVE]: 'export const d = Date.now();\n',
      [HOOK]: 'export const e = Date.now();\n',
      [KERNEL]: 'export const f = Date.now();\n',
    });
    expect(designProblems(project)).toStrictEqual([
      impure(`${PATTERN}:1`, 'Date.now()'),
      impure(`${PRIMITIVE}:1`, 'Date.now()'),
      impure(`${COMPONENT}:1`, 'Date.now()'),
      impure(`${VIEW}:1`, 'Date.now()'),
    ]);
  });

  test('[DESIGN-BUS-U12] stylesheets come first, then each file: its markup, then its render', () => {
    const project = app({
      'src/renderer/src/assets/main.css': 'body {}\n',
      [COMPONENT]: 'export const b = window.name;\nexport const a = <p>{Date.now()}</p>;\n',
    });
    expect(designProblems(project)).toStrictEqual([
      stylesheet('src/renderer/src/assets/main.css'),
      markup(`${COMPONENT}:2`, 'o elemento <p>'),
      impure(`${COMPONENT}:2`, 'Date.now()'),
      impure(`${COMPONENT}:1`, 'window'),
    ]);
  });
});
