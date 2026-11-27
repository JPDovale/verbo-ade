import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BriefService } from '../services/brief.service';
import { DelegateService } from '../services/delegate.service';
import { CreateService } from '../services/create.service';
import { LineupService } from '../services/lineup.service';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { AccountService } from '../../connections/services/account.service';
import { RuntimeService } from '../../connections/services/runtime.service';
import { IgnoreRepository } from '../repositories/ignore.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { PicturesService } from '../services/pictures.service';
import { RecordService } from '../services/record.service';
import { ResolveService } from '../services/resolve.service';
import { RetargetService } from '../services/retarget.service';
import { SendService } from '../services/send.service';
import { SendHandler } from './send.handler';
import { McpsRepository } from '../../connections/repositories/mcps.repository';

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-send-business-'));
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

function handler(w: ReturnType<typeof world>): SendHandler {
  return new SendHandler(
    new SendService(
      new BriefService(
        new ResolveService(
          w.transcripts,
          w.links,
          new AccountService(
            w.registry,
            new MemoryMock({}),
            new FsAdapter(w.secret),
            new McpsRepository(new MemoryMock()),
          ),
          new RetargetService(w.transcripts, w.links, w.registry, new FixedMock()),
        ),
        new DefinitionsRepository(new FsAdapter(w.config)),
        new PlansRepository(new FsAdapter(w.config)),
        new DelegateService(
          new DefinitionsRepository(new FsAdapter(w.config)),
          new PlansRepository(new FsAdapter(w.config)),
          new CreateService(
            w.transcripts,
            w.links,
            new FixedMock(),
            new LineupService(
              new DefinitionsRepository(new FsAdapter(w.config)),
              new PlansRepository(new FsAdapter(w.config)),
              new BindingsRepository(new FsAdapter(w.secret)),
              w.registry,
            ),
          ),
          w.transcripts,
        ),
      ),
      new RecordService(
        w.transcripts,
        new IgnoreRepository(new FsAdapter(w.config)),
        new FixedMock(),
        new PicturesService(w.transcripts, new FsAdapter(w.config), new FixedMock()),
      ),
      new RuntimeService(
        new ClaudeMock(),
        new CodexMock({ events: [{ type: 'text', text: 'Olá!' }] }),
      ),
      w.turns,
    ),
  );
}

describe('SendHandler', () => {
  test('[CHSNDH-BUS-U01] sends the message and answers when the turn ends', async () => {
    const w = world();
    expect(await handler(w).handle({ id: 'c1', text: 'Oi', images: [] })).toStrictEqual({
      ok: true,
      value: { id: 'c1', ok: true },
    });
    expect(w.transcripts.events(CHAT)).toStrictEqual({
      ok: true,
      value: [
        { type: 'user', at: '2026-11-26T12:00:00.000Z', text: 'Oi', images: [] },
        { type: 'text', at: '2026-11-26T12:00:00.000Z', text: 'Olá!' },
        { type: 'end', at: '2026-11-26T12:00:00.000Z', ok: true },
      ],
    });
  });
});
