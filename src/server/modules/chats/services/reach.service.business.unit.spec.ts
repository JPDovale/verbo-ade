import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { ReachService } from './reach.service';

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

const AT = '2026-11-28T09:00:00.000Z';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-reach-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um chat com o agente dado, delegado por `parent` (sem ele, da pessoa). */
function chat(id: string, slug: string, parent?: string): Chat {
  return {
    id,
    title: '',
    runtime: CLAUDE,
    createdAt: AT,
    subject: { kind: 'agent', slug },
    parent,
  };
}

/**
 * Os agentes `chefe`, `redator`, `arte` e `revisor`; a sala `jornal`, liderada pelo chefe (com o
 * redator e a arte), liga o redator ao revisor. O chefe recebeu a `pauta` da pessoa e a passou ao
 * redator (`texto`).
 */
function world() {
  const config = root();
  const definitions = new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/'));
  ['chefe', 'redator', 'arte', 'revisor'].forEach((slug) =>
    definitions.write({ slug, name: slug, description: '', runtime: CLAUDE, systemPrompt: '' }),
  );
  const plans = new PlansRepository(new FsAdapter(config), new FsAdapter('/'));
  plans.write({
    slug: 'jornal',
    name: 'Jornal',
    description: '',
    lead: 'chefe',
    members: ['chefe', 'redator', 'arte'],
    links: [{ from: 'redator', to: 'revisor', kind: 'call' }],
    brief: '',
  });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  transcripts.save(chat('pauta', 'chefe', 'livre'));
  transcripts.save(chat('texto', 'redator', 'pauta'));
  return new ReachService(definitions, plans, transcripts);
}

/** Os slugs dos agentes alcançados. */
function slugs(reach: ReachService, from: Chat): string[] | false {
  const agents = reach.execute(from);
  return agents.ok && agents.value.map((agent) => agent.slug);
}

describe('ReachService', () => {
  test('[REACH-BUS-U01] the chat of the person reaches any agent of the place but its own', () => {
    const reach = world();
    const free: Chat = { id: 'livre', title: '', runtime: CLAUDE, createdAt: AT };
    expect(slugs(reach, free)).toStrictEqual(['arte', 'chefe', 'redator', 'revisor']);
    expect(slugs(reach, chat('direto', 'arte'))).toStrictEqual(['chefe', 'redator', 'revisor']);
  });

  test('[REACH-BUS-U02] an agent with a delegated task reaches the agents the rooms link it to, never one above it', () => {
    const reach = world();
    expect(slugs(reach, chat('pauta', 'chefe', 'livre'))).toStrictEqual(['arte', 'redator']);
    expect(slugs(reach, chat('texto', 'redator', 'pauta'))).toStrictEqual(['revisor']);
    expect(slugs(reach, chat('volta', 'chefe', 'texto'))).toStrictEqual(['arte']);
  });

  test('[REACH-BUS-U03] agents that cannot be read are the answer', () => {
    const config = root();
    const unreadable = { agents: { code: 'io', message: 'Disco ilegível.' } };
    const reach = new ReachService(
      new DefinitionsRepository(
        new FaultyMock(new FsAdapter(config), unreadable),
        new FsAdapter('/'),
      ),
      new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
      new TranscriptsRepository(new FsAdapter(config)),
    );
    const free: Chat = { id: 'livre', title: '', runtime: CLAUDE, createdAt: AT };
    expect(reach.execute(free)).toStrictEqual({
      ok: false,
      error: { code: 'io', message: 'Disco ilegível.' },
    });
  });
});
