import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { CreateService } from '../services/create.service';
import { LineupService } from '../services/lineup.service';
import { SeatService } from '../services/seat.service';
import { CallHandler } from './call.handler';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-call-business-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O agente `revisor` e a sala `entrega` (liderada por ele), com uma conta do Claude Code. */
function world(): { config: string; secret: string; links: LinksRepository } {
  const config = root();
  const secret = root();
  new RegistryRepository(new FsAdapter(secret)).add({
    id: 'claude-casa',
    provider: 'claude-code',
    label: 'Casa',
    auth: 'subscription',
  });
  new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')).write({
    slug: 'revisor',
    name: 'Revisor',
    description: 'Revisa o código.',
    runtime: CLAUDE,
    systemPrompt: 'Revise com cuidado.',
  });
  new PlansRepository(new FsAdapter(config), new FsAdapter('/')).write({
    slug: 'entrega',
    name: 'Entrega',
    description: '',
    lead: 'revisor',
    members: ['revisor'],
    links: [],
    brief: 'Entregar.',
  });
  return { config, secret, links: new LinksRepository(new FsAdapter(secret)) };
}

function handler(w: ReturnType<typeof world>): CallHandler {
  const registry = new RegistryRepository(new FsAdapter(w.secret));
  return new CallHandler(
    new CreateService(
      new TranscriptsRepository(new FsAdapter(w.config)),
      w.links,
      new FixedMock('2026-11-27T09:00:00.000Z'),
      new LineupService(
        new PlansRepository(new FsAdapter(w.config), new FsAdapter('/')),
        registry,
        new CastService(
          new DefinitionsRepository(new FsAdapter(w.config), new FsAdapter('/')),
          new MineService(
            new PersonService(new GitMock([])),
            new PeopleRepository(new FsAdapter('/')),
          ),
        ),
        new SeatService(
          new BindingsRepository(new FsAdapter(w.secret)),
          registry,
          new MineService(
            new PersonService(new GitMock([])),
            new PeopleRepository(new FsAdapter('/')),
          ),
        ),
      ),
    ),
  );
}

describe('CallHandler', () => {
  test('[CALL-BUS-U01] calls a conversation with an agent: it runs as the agent, on its account', async () => {
    const w = world();
    expect(await handler(w).handle({ subject: { kind: 'agent', slug: 'revisor' } })).toStrictEqual({
      ok: true,
      value: {
        id: '2026-11-27-t1',
        title: '',
        runtime: CLAUDE,
        createdAt: '2026-11-27T09:00:00.000Z',
        subject: { kind: 'agent', slug: 'revisor' },
      },
    });
    expect(w.links.find('2026-11-27-t1')).toStrictEqual({ ok: true, value: 'claude-casa' });
  });

  test('[CALL-BUS-U02] a room that does not exist opens nothing', async () => {
    const w = world();
    const called = await handler(w).handle({ subject: { kind: 'room', slug: 'sumida' } });
    expect(called.ok).toBe(false);
    expect(w.links.all()).toStrictEqual({ ok: true, value: {} });
  });
});
