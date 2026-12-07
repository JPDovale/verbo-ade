import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { chatsContract } from '../../../../shared/contracts/chats.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { PicturesService } from '../services/pictures.service';
import { RecordService } from '../services/record.service';
import { IgnoreRepository } from '../repositories/ignore.repository';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { SteerService } from '../services/steer.service';
import { SteerHandler } from './steer.handler';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-steer-contract-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const CHAT = {
  id: 'c1',
  title: 'Oi',
  runtime: CODEX,
  createdAt: '2026-11-26T12:00:00.000Z',
};

/** Uma pasta de configuração com o chat `c1` e uma privada com a conta `codex-trabalho`, ligada a ele. */
function world(): {
  config: string;
  secret: string;
  registry: RegistryRepository;
  transcripts: TranscriptsRepository;
  links: LinksRepository;
  turns: TurnsRepository;
} {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({
    id: 'codex-trabalho',
    provider: 'codex',
    label: 'Trabalho',
    auth: 'subscription',
  });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  transcripts.save(CHAT);
  const links = new LinksRepository(new FsAdapter(secret));
  links.link('c1', 'codex-trabalho');
  return { config, secret, registry, transcripts, links, turns: new TurnsRepository() };
}

/** Quem grava no histórico do chat, na pasta de configuração. */
function record(config: string, transcripts: TranscriptsRepository): RecordService {
  const documents = new FsAdapter(config);
  const clock = new FixedMock('2026-12-07T12:00:00.000Z');
  return new RecordService(
    transcripts,
    new IgnoreRepository(documents),
    clock,
    new PicturesService(transcripts, documents, clock),
  );
}

function handler(w: ReturnType<typeof world>): SteerHandler {
  return new SteerHandler(
    new SteerService(w.turns, w.transcripts, record(w.config, w.transcripts)),
  );
}

describe('SteerHandler (contract)', () => {
  test('[CHSTRH-CTR-U01] serves the steer operation of the chats contract', () => {
    expect(handler(world()).contract).toBe(chatsContract.steer);
  });

  test('[CHSTRH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const w = world();
    w.turns.start('c1');
    w.turns.bindSteer('c1', () => Promise.resolve(ok(true)));
    expect(await dispatch(handler(w), { id: 'c1', text: 'oi', images: [] })).toStrictEqual({
      ok: true,
      value: { id: 'c1' },
    });
  });
});
