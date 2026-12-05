import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { chatsContract } from '../../../../shared/contracts/chats.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { ConcludeService } from '../services/conclude.service';
import { ConcludeHandler } from './conclude.handler';

/** Uma conversa que itera: a tarefa dela existe e é marcada. */
const RUNS = { conclude: () => ok('a'.repeat(32)) };
const ITERATING = { execute: () => true };

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-conclude-handler-'));
  roots.push(dir);
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  transcripts.save({
    id: 'c1',
    title: 'Oi',
    runtime: {
      provider: 'codex',
      model: 'gpt-5.5',
      reasoningEffort: 'high',
      approvalPolicy: 'never',
      sandbox: 'workspace-write',
    },
    createdAt: '2026-11-26T10:00:00.000Z',
  });
  return { transcripts, turns: new TurnsRepository() };
}

function handler(w: ReturnType<typeof world>): ConcludeHandler {
  return new ConcludeHandler(
    new ConcludeService(
      w.transcripts,
      w.turns,
      { runs: RUNS, iterating: ITERATING },
      new FixedMock(),
    ),
  );
}

describe('ConcludeHandler (contract)', () => {
  test('[CHCNCH-CTR-U01] serves the conclude operation of the chats contract', () => {
    expect(handler(world()).contract).toBe(chatsContract.conclude);
  });

  test('[CHCNCH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler(world()), { id: 'c1', concluded: false })).toStrictEqual({
      ok: true,
      value: { id: 'c1', concluded: false },
    });
  });
});
