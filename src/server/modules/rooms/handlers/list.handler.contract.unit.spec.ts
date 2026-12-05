import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { roomsContract } from '../../../../shared/contracts/rooms.contract';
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
  const dir = mkdtempSync(join(tmpdir(), 'verbo-rooms-list-contract-'));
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

const room = {
  name: 'Revisão',
  description: '',
  lead: 'vega',
  members: ['vega', 'sirius'],
  links: [{ from: 'vega', to: 'sirius', kind: 'call' }],
  slug: 'review',
  brief: 'Revisar.',
};

/** A revisão que o disco dá ao arquivo: os 16 primeiros dígitos do sha256 do conteúdo. */
function revisionAt(dir: string, path: string): string {
  return createHash('sha256')
    .update(readFileSync(join(dir, path)))
    .digest('hex')
    .slice(0, 16);
}

describe('ListHandler (contract)', () => {
  test('[RMLISH-CTR-U01] serves the list operation of the rooms contract', () => {
    expect(handler(root()).contract).toBe(roomsContract.list);
  });

  test('[RMLISH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const dir = configWithRoom();
    expect(await dispatch(handler(dir), {})).toStrictEqual({
      ok: true,
      value: {
        rooms: [room],
        invalid: [],
        revisions: { review: revisionAt(dir, 'rooms/review/room.md') },
      },
    });
  });
});
