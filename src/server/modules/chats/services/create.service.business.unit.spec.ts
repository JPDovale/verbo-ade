import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LineupService } from './lineup.service';
import { SeatService } from './seat.service';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { CreateService } from './create.service';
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
  allowedTools: ['Bash'],
  disallowedTools: [],
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-create-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AT = '2026-11-26T12:00:00.000Z';
const BROKEN = { code: 'io-failed', message: 'disco cheio' };

function world(failures: Readonly<Record<string, typeof BROKEN>> = {}) {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  const links = new LinksRepository(new FaultyMock(new FsAdapter(secret), failures));
  const create = new CreateService(
    new TranscriptsRepository(new FaultyMock(new FsAdapter(config), failures)),
    links,
    new FixedMock(AT),
    new LineupService(
      new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
      registry,
      new CastService(
        new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
        new MineService(
          new PersonService(new GitMock([])),
          new PeopleRepository(new FsAdapter('/')),
        ),
      ),
      new SeatService(
        new BindingsRepository(new FsAdapter(secret)),
        registry,
        new MineService(
          new PersonService(new GitMock([])),
          new PeopleRepository(new FsAdapter('/')),
        ),
      ),
    ),
  );
  return { config, links, create };
}

describe('CreateService', () => {
  test('[CHCRES-BUS-U01] creates the chat folder with the chosen runtime and links the account', async () => {
    const { config, links, create } = world();
    expect(await create.execute({ connection: 'claude-casa', runtime: CLAUDE })).toStrictEqual({
      ok: true,
      value: { id: '2026-11-26-t1', title: '', runtime: CLAUDE, createdAt: AT },
    });
    expect(readFileSync(join(config, 'chats/2026-11-26-t1/chat.md'), 'utf8')).toBe(
      [
        '---',
        'version: 1',
        'title: ""',
        'runtime:',
        '  provider: claude-code',
        '  model: claude-opus-5-5',
        '  effort: high',
        '  permissionMode: acceptEdits',
        '  allowedTools:',
        '    - Bash',
        '  disallowedTools: []',
        `createdAt: ${AT}`,
        '---',
        '',
        '',
      ].join('\n'),
    );
    expect(links.find('2026-11-26-t1')).toStrictEqual({ ok: true, value: 'claude-casa' });
  });

  test('[CHCRES-BUS-U02] a runtime of another provider than the account creates nothing', async () => {
    const { config, create } = world();
    const codex = {
      provider: 'codex' as const,
      model: 'gpt-5.5',
      reasoningEffort: 'low' as const,
      approvalPolicy: 'never' as const,
      sandbox: 'read-only' as const,
    };
    expect(await create.execute({ connection: 'claude-casa', runtime: codex })).toStrictEqual({
      ok: false,
      error: {
        code: 'provider-mismatch',
        message: 'A conta claude-casa é do claude-code, mas o chat roda no codex.',
      },
    });
    expect(existsSync(join(config, 'chats'))).toBe(false);
  });

  test('[CHCRES-BUS-U03] an account that does not exist creates nothing', async () => {
    const { config, create } = world();
    expect(await create.execute({ connection: 'sumiu', runtime: CLAUDE })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "sumiu".' },
    });
    expect(existsSync(join(config, 'chats'))).toBe(false);
  });

  test('[CHCRES-BUS-U04] a failure saving the chat or the link comes back', async () => {
    const unsaved = world({ 'chats/2026-11-26-t1/chat.md': BROKEN });
    const unlinked = world({ 'chats.yaml': BROKEN });
    expect(
      await unsaved.create.execute({ connection: 'claude-casa', runtime: CLAUDE }),
    ).toStrictEqual({
      ok: false,
      error: BROKEN,
    });
    expect(
      await unlinked.create.execute({ connection: 'claude-casa', runtime: CLAUDE }),
    ).toStrictEqual({
      ok: false,
      error: BROKEN,
    });
  });

  test('[CHCRES-BUS-U05] a conversation with an agent keeps who it talks with and runs as the agent, on its account', async () => {
    const { config, links, create } = world();
    new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')).write({
      slug: 'revisor',
      name: 'Revisor',
      description: '',
      runtime: CLAUDE,
      systemPrompt: '',
    });
    expect(await create.execute({ subject: { kind: 'agent', slug: 'revisor' } })).toStrictEqual({
      ok: true,
      value: {
        id: '2026-11-26-t1',
        title: '',
        runtime: CLAUDE,
        createdAt: AT,
        subject: { kind: 'agent', slug: 'revisor' },
      },
    });
    expect(links.find('2026-11-26-t1')).toStrictEqual({ ok: true, value: 'claude-casa' });
    expect((await create.execute({ subject: { kind: 'room', slug: 'sumida' } })).ok).toBe(false);
  });

  test('[CHCRES-BUS-U06] a chat of a project keeps the root of the project', async () => {
    const { create } = world();
    const project = root();
    expect(
      await create.execute({ connection: 'claude-casa', runtime: CLAUDE, project }),
    ).toStrictEqual({
      ok: true,
      value: { id: '2026-11-26-t1', title: '', runtime: CLAUDE, createdAt: AT, project },
    });
  });
  test('[CHCRES-BUS-U07] a delegated task keeps who delegated and the worktree it works in', async () => {
    const { config, create } = world();
    new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')).write({
      slug: 'revisor',
      name: 'Revisor',
      description: '',
      runtime: CLAUDE,
      systemPrompt: '',
    });
    const worktree = { path: '/sandboxes/busca-t2', branch: 'verbo/busca-t1', from: 'main' };
    expect(
      await create.execute({
        subject: { kind: 'agent', slug: 'revisor' },
        parent: 'livre',
        worktree,
      }),
    ).toStrictEqual({
      ok: true,
      value: {
        id: '2026-11-26-t1',
        title: '',
        runtime: CLAUDE,
        createdAt: AT,
        subject: { kind: 'agent', slug: 'revisor' },
        parent: 'livre',
        worktree,
      },
    });
  });

  test('[CHCRES-BUS-U08] a subagent keeps who called it, the label of its part and the worktree of the caller', async () => {
    const { create } = world();
    const worktree = { path: '/copias/loja-t1', branch: 'verbo/indicacao', from: 'main' };
    expect(
      await create.execute({
        connection: 'claude-casa',
        runtime: CLAUDE,
        project: '/repos/loja',
        worktree,
        subagent: { caller: 'pessoa', label: 'testes' },
      }),
    ).toStrictEqual({
      ok: true,
      value: {
        id: '2026-11-26-t1',
        title: '',
        runtime: CLAUDE,
        createdAt: AT,
        subagent: { caller: 'pessoa', label: 'testes' },
        worktree,
        project: '/repos/loja',
      },
    });
  });

  test('[CHCRES-BUS-U09] the chat that reviews a pull request keeps it, with the account that reviews', async () => {
    const { config, create } = world();
    new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')).write({
      slug: 'revisor',
      name: 'Revisor',
      description: '',
      runtime: CLAUDE,
      systemPrompt: '',
    });
    const review = { repository: 'ana/loja', number: 12, commit: 'abc123', login: 'ana' };
    const created = await create.execute({ subject: { kind: 'agent', slug: 'revisor' }, review });
    expect(created.ok && created.value.review).toStrictEqual(review);
  });
});
