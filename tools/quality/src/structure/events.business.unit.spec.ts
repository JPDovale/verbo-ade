import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { eventProblems } from './events.js';
import { loadApp, type AppProject } from './project.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: { 'src/preload/index.ts': 'A ponte.' },
    folders: {
      'shared/kernel': { role: 'kernel', description: 'O que todo processo usa.' },
      'shared/contracts': { role: 'contract', description: 'Os contratos do IPC.' },
      'shared/bridge': { role: 'bridge', description: 'Os contratos expostos ao renderer.' },
      'server/modules/*/repositories': { role: 'repository', description: 'Os arquivos.' },
      'renderer/src/modules/*/hooks': { role: 'hook', description: 'Os hooks do módulo.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-events-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, MANIFEST);
}

const CONTRACTS = 'src/shared/contracts';
const NOTES = `${CONTRACTS}/notes.contract.ts`;
const BRIDGE = 'src/shared/bridge/verbo.bridge.ts';
const NOTES_CODE = [
  "export const notesContract = defineContract('notes', {});",
  "export const notesEvents = defineEvents('notes', { changed: byId, 'wrote': byId });",
  '',
].join('\n');
const BRIDGE_CODE = 'export const verboEvents = { notes: notesEvents };\n';
const REPOSITORY = 'src/server/modules/notes/repositories/notes.repository.ts';
const HOOK = 'src/renderer/src/modules/notes/hooks/use-notes.hook.ts';

function S029(location: string, message: string, hint: string) {
  return { code: 'VERBO-S029', location, message, hint };
}

const DECLARE_HINT =
  'Os eventos de um módulo moram no contrato dele: export const <x>Events = defineEvents(<x>, { <evento>: <schema> }), com o nome do arquivo no namespace.';
const LITERAL_HINT =
  'Use o canal do evento do contrato (<x>Events.<evento>.channel), ou o evento inteiro.';
const BRIDGE_HINT =
  'Assine com window.verbo.on(<x>Events.<evento>.channel, …), ou pelo store dos recursos.';

describe('eventProblems', () => {
  test('[EVENTS-BUS-U01] events declared in the contract, exposed in the bridge and used by reference pass', () => {
    const project = app({
      [NOTES]: NOTES_CODE,
      [BRIDGE]: BRIDGE_CODE,
      [REPOSITORY]: 'transport.publish(notesEvents.changed, { id });\n',
      [HOOK]: 'window.verbo.on(notesEvents.wrote.channel, read);\n',
      'src/preload/index.ts': 'ipcRenderer.on(EVENT_CHANNEL, spread);\n',
    });
    expect(eventProblems(project)).toStrictEqual([]);
  });

  test('[EVENTS-BUS-U02] events outside the shape, or declared outside a contract, are reported', () => {
    const project = app({
      [NOTES]: "export const notesEvents = defineEvents('notas', {});\n",
      [`${CONTRACTS}/tags.contract.ts`]: 'export const tagsEvents = makeEvents({});\n',
      [REPOSITORY]: "const mine = defineEvents('notes', {});\n",
    });
    expect(eventProblems(project)).toStrictEqual([
      S029(NOTES, "notesEvents não é defineEvents('notes', { … }).", DECLARE_HINT),
      S029(
        `${CONTRACTS}/tags.contract.ts`,
        "tagsEvents não é defineEvents('tags', { … }).",
        DECLARE_HINT,
      ),
      S029(`${REPOSITORY}:1`, 'Um evento declarado fora do contrato do módulo.', DECLARE_HINT),
    ]);
  });

  test('[EVENTS-BUS-U03] events missing from the bridge, a channel written by hand and the renderer behind the bridge are reported', () => {
    const project = app({
      [NOTES]: NOTES_CODE,
      [BRIDGE]: 'export const verboEvents = { notes: other };\n',
      [REPOSITORY]: "send('notes:wrote', data);\nconst fine = 'notes:read';\n",
      [HOOK]: "window.verbo.on('notes:changed', read);\nipcRenderer.on(EVENT_CHANNEL, read);\n",
    });
    expect(eventProblems(project)).toStrictEqual([
      S029(
        NOTES,
        'notesEvents não está exposto na ponte.',
        'Inclua os eventos no catálogo de src/shared/bridge/verbo.bridge.ts (é por ali que o renderer os assina).',
      ),
      S029(`${HOOK}:1`, 'O canal do evento "notes:changed" está escrito à mão.', LITERAL_HINT),
      S029(
        `${HOOK}:2`,
        'O renderer usa ipcRenderer: os eventos chegam só pela ponte.',
        BRIDGE_HINT,
      ),
      S029(
        `${HOOK}:2`,
        'O renderer usa EVENT_CHANNEL: os eventos chegam só pela ponte.',
        BRIDGE_HINT,
      ),
      S029(`${REPOSITORY}:1`, 'O canal do evento "notes:wrote" está escrito à mão.', LITERAL_HINT),
    ]);
  });
});
