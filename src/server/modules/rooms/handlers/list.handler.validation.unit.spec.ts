import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { PlansRepository } from '../repositories/plans.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

function handler(dir: string): ListHandler {
  return new ListHandler(
    new ListService(new PlansRepository(new FsAdapter(dir), new FsAdapter('/'))),
  );
}

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-rooms-list-validation-'));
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

/** Uma pasta de configuração com dois agentes. */
function config(): string {
  const dir = root();
  ['vega', 'sirius'].forEach((slug) =>
    put(
      dir,
      `agents/${slug}/agent.md`,
      '---\nname: Agente\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: low\n  permissionMode: plan\n---\nTrabalhe.',
    ),
  );
  return dir;
}

/** Uma pasta de configuração com dois agentes e a sala deles. */
function configWithRoom(): string {
  const dir = config();
  put(
    dir,
    'rooms/review/room.md',
    '---\nname: Revisão\nlead: vega\nmembers: [vega, sirius]\nlinks:\n  - { from: vega, to: sirius, kind: call }\n---\nRevisar.',
  );
  return dir;
}

describe('ListHandler (validation)', () => {
  test('[RMLISH-VAL-U01] refuses an input with fields the operation does not take', async () => {
    expect(await dispatch(handler(configWithRoom()), { all: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "all"' },
    });
  });
});
