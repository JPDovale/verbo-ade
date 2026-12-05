import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { PlansRepository } from '../repositories/plans.repository';
import { ListService } from './list.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-rooms-list-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function put(dir: string, path: string, text: string): void {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}

const ROOM_FILE = [
  '---',
  'name: Revisão',
  'description: ""',
  'lead: vega',
  'members:',
  '  - vega',
  '  - sirius',
  'links:',
  '  - from: vega',
  '    to: sirius',
  '    kind: call',
  '  - from: sirius',
  '    to: vega',
  '    kind: report',
  '---',
  '',
  'Revisar os PRs.',
].join('\n');

const room = {
  name: 'Revisão',
  description: '',
  lead: 'vega',
  members: ['vega', 'sirius'],
  links: [
    { from: 'vega', to: 'sirius', kind: 'call' },
    { from: 'sirius', to: 'vega', kind: 'report' },
  ],
  slug: 'review',
  brief: 'Revisar os PRs.',
} as const;

/** A revisão que o disco dá ao arquivo: os 16 primeiros dígitos do sha256 do conteúdo. */
function revisionAt(dir: string, path: string): string {
  return createHash('sha256')
    .update(readFileSync(join(dir, path)))
    .digest('hex')
    .slice(0, 16);
}

describe('ListService', () => {
  test('[RMLISS-BUS-U01] answers the valid rooms and the entries that are not one', () => {
    const dir = root();
    put(dir, 'rooms/review/room.md', ROOM_FILE);
    put(dir, 'rooms/notes.txt', 'Anotações.');
    expect(
      new ListService(new PlansRepository(new FsAdapter(dir), new FsAdapter('/'))).execute(),
    ).toStrictEqual({
      ok: true,
      value: {
        rooms: [room],
        invalid: [
          {
            scope: 'config',
            path: 'rooms/notes.txt',
            message: 'rooms/notes.txt: a pasta rooms só guarda uma pasta por sala.',
          },
        ],
        revisions: { review: revisionAt(dir, 'rooms/review/room.md') },
      },
    });
  });

  test('[RMLISS-BUS-U02] with no rooms folder there are no rooms', () => {
    expect(
      new ListService(new PlansRepository(new FsAdapter(root()), new FsAdapter('/'))).execute(),
    ).toStrictEqual({
      ok: true,
      value: { rooms: [], invalid: [], revisions: {} },
    });
  });
});
