import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { roomsContract } from '../../../../shared/contracts/rooms.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PlansRepository } from '../repositories/plans.repository';
import { SaveService } from '../services/save.service';
import { SaveHandler } from './save.handler';

function handler(dir: string): SaveHandler {
  return new SaveHandler(
    new SaveService(
      new PlansRepository(new FsAdapter(dir), new FsAdapter('/')),
      new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')),
    ),
  );
}

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-rooms-save-contract-'));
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

const room = {
  name: 'Revisão',
  description: '',
  lead: 'vega',
  members: ['vega', 'sirius'],
  links: [{ from: 'vega', to: 'sirius', kind: 'call' }],
  slug: 'review',
  brief: 'Revisar.',
};

describe('SaveHandler (contract)', () => {
  test('[RMSAVH-CTR-U01] serves the save operation of the rooms contract', () => {
    expect(handler(root()).contract).toBe(roomsContract.save);
  });

  test('[RMSAVH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler(config()), room)).toStrictEqual({ ok: true, value: room });
  });
});
