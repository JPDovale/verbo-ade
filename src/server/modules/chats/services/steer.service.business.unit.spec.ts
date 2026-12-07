import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { Chat, SteerMessage } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { IgnoreRepository } from '../repositories/ignore.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { PicturesService } from './pictures.service';
import { RecordService } from './record.service';
import { SteerService } from './steer.service';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AT = '2026-12-07T12:00:00.000Z';
const CHAT: Chat = { id: 'c1', title: 'Oi', runtime: CODEX, createdAt: AT };

/** O chat `c1` gravado, os turnos e o serviço. */
function world(): {
  turns: TurnsRepository;
  transcripts: TranscriptsRepository;
  steer: SteerService;
} {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-steer-'));
  roots.push(dir);
  const documents = new FsAdapter(dir);
  const transcripts = new TranscriptsRepository(documents);
  transcripts.save(CHAT);
  const record = new RecordService(
    transcripts,
    new IgnoreRepository(documents),
    new FixedMock(AT),
    new PicturesService(transcripts, documents, new FixedMock(AT)),
  );
  const turns = new TurnsRepository();
  return { turns, transcripts, steer: new SteerService(turns, transcripts, record) };
}

/** Os eventos gravados no histórico do chat, sem a hora. */
function recorded(transcripts: TranscriptsRepository): unknown[] {
  const events = transcripts.events(CHAT);
  if (!events.ok) throw new Error(events.error.message);
  return events.value.map(({ at: _at, ...event }) => event);
}

describe('SteerService', () => {
  test('[CHSTRS-BUS-U01] the message goes to the running turn and into its history, with the images saved', async () => {
    const w = world();
    const received: SteerMessage[] = [];
    w.turns.start('c1');
    w.turns.bindSteer('c1', (message) => {
      received.push(message);
      return Promise.resolve(ok(true));
    });
    const image = { name: 'tela.png', mediaType: 'image/png' as const, data: 'iVBORw0K' };
    const steered = await w.steer.execute({ id: 'c1', text: 'use o banco', images: [image] });
    expect(steered).toStrictEqual({ ok: true, value: { id: 'c1' } });
    expect(received.map(({ text, images }) => [text, images.map((one) => one.data)])).toStrictEqual(
      [['use o banco', ['iVBORw0K']]],
    );
    const [user] = recorded(w.transcripts);
    expect(user).toMatchObject({ type: 'user', text: 'use o banco', steered: true });
  });

  test('[CHSTRS-BUS-U02] without a running turn the message is refused and nothing is recorded', async () => {
    const w = world();
    const steered = await w.steer.execute({ id: 'c1', text: 'oi', images: [] });
    expect(steered.ok ? '' : steered.error.code).toBe('not-running');
    expect(recorded(w.transcripts)).toStrictEqual([]);
  });

  test('[CHSTRS-BUS-U03] a turn whose provider takes no messages in the middle, or that was stopped, refuses it', async () => {
    const w = world();
    w.turns.start('c1');
    const unbound = await w.steer.execute({ id: 'c1', text: 'oi', images: [] });
    w.turns.bindSteer('c1', () => Promise.resolve(ok(true)));
    w.turns.halt('c1');
    const stopped = await w.steer.execute({ id: 'c1', text: 'oi', images: [] });
    expect([unbound, stopped].map((one) => (one.ok ? '' : one.error.code))).toStrictEqual([
      'not-steerable',
      'not-steerable',
    ]);
    expect(recorded(w.transcripts)).toStrictEqual([]);
  });

  test('[CHSTRS-BUS-U04] when the provider refuses it, the history says the message did not reach the agent', async () => {
    const w = world();
    w.turns.start('c1');
    w.turns.bindSteer('c1', () =>
      Promise.resolve(fail({ code: 'turn-ending', message: 'O turno já estava terminando.' })),
    );
    const steered = await w.steer.execute({ id: 'c1', text: 'mais isto', images: [] });
    expect(steered.ok ? '' : steered.error.code).toBe('turn-ending');
    expect(recorded(w.transcripts)).toStrictEqual([
      { type: 'user', text: 'mais isto', images: [], steered: true },
      {
        type: 'error',
        message: 'A mensagem não chegou ao agente: O turno já estava terminando.',
      },
    ]);
  });

  test('[CHSTRS-BUS-U05] an empty message is refused', async () => {
    const w = world();
    w.turns.start('c1');
    const steered = await w.steer.execute({ id: 'c1', text: '  ', images: [] });
    expect(steered.ok ? '' : steered.error.code).toBe('empty-message');
  });
});
