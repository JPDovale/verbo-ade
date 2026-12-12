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

/** As recusas do serviço, com a mensagem inteira. */
const IDLE = fail({
  code: 'not-running',
  message: 'Nenhum turno está rodando neste chat: mande a mensagem normalmente.',
});
const UNSTEERABLE = fail({
  code: 'not-steerable',
  message: 'Este turno não aceita mensagens no meio: espere ele terminar ou interrompa.',
});

describe('SteerService', () => {
  test('[STEE0-BUS-U01] the message goes to the running turn and into its history, with the images saved', async () => {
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
    expect(w.transcripts.events(CHAT)).toStrictEqual(
      ok([
        {
          type: 'user',
          text: 'use o banco',
          images: ['attachments/t1.png'],
          steered: true,
          at: AT,
        },
      ]),
    );
  });

  test('[STEE0-BUS-U02] without a running turn the message is refused and nothing is recorded', async () => {
    const w = world();
    const steered = await w.steer.execute({ id: 'c1', text: 'oi', images: [] });
    expect(steered).toStrictEqual(IDLE);
    expect(w.transcripts.events(CHAT)).toStrictEqual(ok([]));
  });

  test('[STEE0-BUS-U03] a turn whose provider takes no messages in the middle, or that was stopped, refuses it', async () => {
    const w = world();
    w.turns.start('c1');
    const unbound = await w.steer.execute({ id: 'c1', text: 'oi', images: [] });
    w.turns.bindSteer('c1', () => Promise.resolve(ok(true)));
    w.turns.halt('c1');
    const stopped = await w.steer.execute({ id: 'c1', text: 'oi', images: [] });
    expect([unbound, stopped]).toStrictEqual([UNSTEERABLE, UNSTEERABLE]);
    expect(w.transcripts.events(CHAT)).toStrictEqual(ok([]));
  });

  test('[STEE0-BUS-U04] when the provider refuses it, the history says the message did not reach the agent', async () => {
    const w = world();
    w.turns.start('c1');
    w.turns.bindSteer('c1', () =>
      Promise.resolve(fail({ code: 'turn-ending', message: 'O turno já estava terminando.' })),
    );
    const steered = await w.steer.execute({ id: 'c1', text: 'mais isto', images: [] });
    expect(steered).toStrictEqual(
      fail({ code: 'turn-ending', message: 'O turno já estava terminando.' }),
    );
    expect(w.transcripts.events(CHAT)).toStrictEqual(
      ok([
        { type: 'user', text: 'mais isto', images: [], steered: true, at: AT },
        {
          type: 'error',
          message: 'A mensagem não chegou ao agente: O turno já estava terminando.',
          at: AT,
        },
      ]),
    );
  });

  test('[STEE0-BUS-U05] an empty message is refused', async () => {
    const w = world();
    w.turns.start('c1');
    const steered = await w.steer.execute({ id: 'c1', text: '  ', images: [] });
    expect(steered).toStrictEqual(
      fail({ code: 'empty-message', message: 'Escreva uma mensagem ou anexe uma imagem.' }),
    );
  });

  test('[STEE0-BUS-U06] a turn running in an archived chat refuses the message and records nothing', async () => {
    const w = world();
    const received: SteerMessage[] = [];
    w.transcripts.save({ ...CHAT, archivedAt: AT });
    w.turns.start('c1');
    w.turns.bindSteer('c1', (message) => {
      received.push(message);
      return Promise.resolve(ok(true));
    });
    const steered = await w.steer.execute({ id: 'c1', text: 'oi', images: [] });
    expect(steered).toStrictEqual(
      fail({
        code: 'archived',
        message:
          'Esta conversa está arquivada: desarquive-a para continuar, ou comece uma conversa nova.',
      }),
    );
    expect(received).toStrictEqual([]);
    expect(w.transcripts.events({ ...CHAT, archivedAt: AT })).toStrictEqual(ok([]));
  });
});
