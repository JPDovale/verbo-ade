import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { AbandonService } from '../services/abandon.service';
import { AbandonHandler } from './abandon.handler';
import { StopService } from '../services/stop.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-abandon-handler-'));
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

function handler(w: ReturnType<typeof world>): AbandonHandler {
  return new AbandonHandler(
    new AbandonService(w.transcripts, new StopService(w.turns), new FixedMock()),
  );
}

describe('AbandonHandler', () => {
  test('[CHABNH-BUS-U01] hands the chat and the choice to the service', async () => {
    const w = world();
    expect(await handler(w).handle({ id: 'c1', abandoned: true })).toStrictEqual({
      ok: true,
      value: { id: 'c1', abandoned: true },
    });
  });
});
