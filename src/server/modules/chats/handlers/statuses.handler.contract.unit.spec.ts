import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { chatsContract } from '../../../../shared/contracts/chats.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { StatusesService } from '../services/statuses.service';
import { StatusesHandler } from './statuses.handler';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(): StatusesHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-statuses-'));
  roots.push(dir);
  const transcripts = new TranscriptsRepository(new FsAdapter(dir));
  return new StatusesHandler(
    new StatusesService(transcripts, new TurnsRepository(), { execute: () => ok({ pulls: [] }) }),
  );
}

describe('StatusesHandler', () => {
  test('[STAT3-CTR-U01] maps the statuses operation', async () => {
    const subject = handler();
    expect(subject.contract).toBe(chatsContract.statuses);
    expect(await dispatch(subject, {})).toStrictEqual({ ok: true, value: { chats: [] } });
  });
});
