import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, assert, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Room } from '../../../../shared/schemas/room.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/home/mocks/fixed.mock';
import { PlansRepository } from './plans.repository';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-rooms-plans-'));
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

const refused: AppError = { code: 'read-only', message: 'Pasta só de leitura.' };

/** Uma pasta em que nada se escreve. */
class ReadOnlyAdapter extends FsAdapter {
  override writeMarkdown(_path: string): Result<string, AppError> {
    return fail(refused);
  }
}

const saved: Room = { ...room, members: [...room.members], links: [...room.links] };

describe('PlansRepository', () => {
  test('[RMPLNR-BUS-U01] reads a room: the frontmatter and the mission in the body', () => {
    const dir = root();
    put(dir, 'rooms/review/room.md', ROOM_FILE);
    expect(
      new PlansRepository(new FsAdapter(dir), new FsAdapter('/')).read('review'),
    ).toStrictEqual({
      ok: true,
      value: saved,
    });
  });

  test('[RMPLNR-BUS-U02] refuses a name that is not kebab-case without touching the disk', () => {
    expect(
      new PlansRepository(new FsAdapter(root()), new FsAdapter('/')).read('../fora'),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-slug',
        message: '(raiz): Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[RMPLNR-BUS-U03] a frontmatter outside the schema names the file and the problems', () => {
    const dir = root();
    put(dir, 'rooms/review/room.md', '---\nname: Revisão\nmembers: []\n---\n');
    expect(
      new PlansRepository(new FsAdapter(dir), new FsAdapter('/')).read('review'),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-room',
        message:
          'rooms/review/room.md: lead: Invalid input: expected string, received undefined; members: Too small: expected array to have >=1 items',
      },
    });
  });

  test('[RMPLNR-BUS-U04] lists the valid rooms and reports every entry that is not one', () => {
    const dir = root();
    put(dir, 'rooms/review/room.md', ROOM_FILE);
    put(dir, 'rooms/notes.txt', 'Anotações.');
    mkdirSync(join(dir, 'rooms/empty'));
    expect(new PlansRepository(new FsAdapter(dir), new FsAdapter('/')).list()).toStrictEqual({
      ok: true,
      value: {
        rooms: [saved],
        invalid: [
          {
            scope: 'config',
            path: 'rooms/empty/room.md',
            message: 'rooms/empty/room.md não existe.',
          },
          {
            scope: 'config',
            path: 'rooms/notes.txt',
            message: 'rooms/notes.txt: a pasta rooms só guarda uma pasta por sala.',
          },
        ],
      },
    });
  });

  test('[RMPLNR-BUS-U05] without the rooms folder there is nothing to list', () => {
    expect(new PlansRepository(new FsAdapter(root()), new FsAdapter('/')).list()).toStrictEqual({
      ok: true,
      value: { rooms: [], invalid: [] },
    });
  });

  test('[RMPLNR-BUS-U06] writes the room as its folder with room.md, and reads it back', () => {
    const dir = root();
    const repository = new PlansRepository(new FsAdapter(dir), new FsAdapter('/'));
    expect(repository.write(saved)).toStrictEqual({ ok: true, value: saved });
    expect(readFileSync(join(dir, 'rooms/review/room.md'), 'utf8')).toBe(ROOM_FILE);
    expect(repository.read('review')).toStrictEqual({ ok: true, value: saved });
  });

  test('[RMPLNR-BUS-U07] a write the disk refuses fails the same way, and a bad name never writes', () => {
    const dir = root();
    expect(
      new PlansRepository(new ReadOnlyAdapter(dir), new FsAdapter('/')).write(saved),
    ).toStrictEqual({
      ok: false,
      error: refused,
    });
    expect(
      new PlansRepository(new FsAdapter(dir), new FsAdapter('/')).write({
        ...saved,
        slug: '../fora',
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-slug',
        message: '(raiz): Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
    expect(existsSync(join(dir, 'rooms'))).toBe(false);
  });

  test('[RMPLNR-BUS-U08] removes the whole folder of a room, and not what is not a room', () => {
    const dir = root();
    put(dir, 'rooms/review/room.md', ROOM_FILE);
    const repository = new PlansRepository(new FsAdapter(dir), new FsAdapter('/'));
    expect(repository.remove('review')).toStrictEqual({ ok: true, value: 'review' });
    expect(existsSync(join(dir, 'rooms/review'))).toBe(false);
    expect(repository.remove('review')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'rooms/review/room.md não existe.' },
    });
  });

  test('[RMPLNR-BUS-U09] with a project, the rooms live in its .verbo, apart from the config folder', () => {
    const config = root();
    const project = root();
    const plans = new PlansRepository(new FsAdapter(config), new FsAdapter('/'));
    expect(plans.write(saved, project)).toStrictEqual({ ok: true, value: saved });
    expect(existsSync(join(project, '.verbo/rooms/review/room.md'))).toBe(true);
    expect(plans.list()).toStrictEqual({ ok: true, value: { rooms: [], invalid: [] } });
    expect(plans.list(project)).toStrictEqual({ ok: true, value: { rooms: [saved], invalid: [] } });
    put(project, '.verbo/rooms/stray.md', 'solto');
    expect(plans.list(project)).toStrictEqual({
      ok: true,
      value: {
        rooms: [saved],
        invalid: [
          {
            scope: 'project',
            path: '.verbo/rooms/stray.md',
            message: '.verbo/rooms/stray.md: a pasta rooms só guarda uma pasta por sala.',
          },
        ],
      },
    });
    expect(plans.remove('review', project)).toStrictEqual({ ok: true, value: 'review' });
    expect(existsSync(join(project, '.verbo/rooms/review'))).toBe(false);
  });

  test('[RMPLNR-BUS-U10] saving with the revision it was opened at refuses to overwrite a later change', () => {
    const dir = root();
    const plans = new PlansRepository(new FsAdapter(dir), new FsAdapter('/'));
    plans.write(saved);
    const opened = plans.revisions();
    assert(opened.ok);
    const revision = opened.value['review'];
    put(dir, 'rooms/review/room.md', `${ROOM_FILE}\nE os testes.`);
    expect(plans.write(saved, undefined, revision)).toStrictEqual({
      ok: false,
      error: {
        code: 'stale-room',
        message: 'rooms/review/room.md mudou depois de aberta: abra de novo antes de salvar.',
      },
    });
    const now = plans.revisions();
    assert(now.ok);
    expect(plans.write(saved, undefined, now.value['review'])).toStrictEqual({
      ok: true,
      value: saved,
    });
  });

  test('[RMPLNR-BUS-U11] the rooms of a folder of a context live in the .verbo of its primary', () => {
    const primary = root();
    const member = root();
    put(primary, '.verbo/rooms/review/room.md', ROOM_FILE);
    const plans = new PlansRepository(
      new FsAdapter(root()),
      new FsAdapter('/'),
      new FixedMock({ [member]: primary }),
    );
    expect(plans.read('review', member)).toStrictEqual(plans.read('review', primary));
    expect(plans.read('review', member).ok).toBe(true);
    expect(existsSync(join(member, '.verbo'))).toBe(false);
  });
});
