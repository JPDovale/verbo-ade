import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { LineupService } from './lineup.service';
import { SeatService } from './seat.service';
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

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-lineup-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const BROKEN = { code: 'io-failed', message: 'disco cheio' };

/**
 * Duas contas do Claude Code e uma do Codex; o agente `revisor` (Claude Code), o `escritor` (Codex,
 * sem conta do Codex ligada) e a sala `entrega`, liderada pelo `revisor`.
 */
function world(failures: Readonly<Record<string, typeof BROKEN>> = {}) {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  registry.add({ id: 'claude-obra', provider: 'claude-code', label: 'Obra', auth: 'subscription' });
  const definitions = new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/'));
  definitions.write({
    slug: 'revisor',
    name: 'Revisor',
    description: '',
    runtime: CLAUDE,
    systemPrompt: '',
  });
  definitions.write({
    slug: 'escritor',
    name: 'Escritor',
    description: '',
    runtime: CODEX,
    systemPrompt: '',
  });
  new PlansRepository(new FsAdapter(config), new FsAdapter('/')).write({
    slug: 'entrega',
    name: 'Entrega',
    description: '',
    lead: 'revisor',
    members: ['revisor', 'escritor'],
    links: [],
    brief: '',
  });
  const bindings = new BindingsRepository(new FaultyMock(new FsAdapter(secret), failures));
  const mine = new MineService(
    new PersonService(new GitMock([])),
    new PeopleRepository(new FsAdapter('/')),
  );
  const lineups = new LineupService(
    new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
    registry,
    new CastService(definitions, mine),
    new SeatService(bindings, registry, mine),
  );
  return { bindings, registry, lineups };
}

describe('LineupService', () => {
  test('[LINEUP-BUS-U01] a chosen runtime runs on the chosen account of its provider', async () => {
    const { lineups } = world();
    expect(await lineups.execute({ connection: 'claude-obra', runtime: CLAUDE })).toStrictEqual({
      ok: true,
      value: { connection: 'claude-obra', runtime: CLAUDE },
    });
    expect(await lineups.execute({ connection: 'claude-obra', runtime: CODEX })).toStrictEqual({
      ok: false,
      error: {
        code: 'provider-mismatch',
        message: 'A conta claude-obra é do claude-code, mas o chat roda no codex.',
      },
    });
    expect((await lineups.execute({ connection: 'sumida', runtime: CLAUDE })).ok).toBe(false);
  });

  test('[LINEUP-BUS-U02] an agent runs with its runtime, on the account bound to it or else the first of its provider', async () => {
    const { bindings, lineups } = world();
    const agent = { subject: { kind: 'agent' as const, slug: 'revisor' } };
    expect(await lineups.execute(agent)).toStrictEqual({
      ok: true,
      value: { runtime: CLAUDE, connection: 'claude-casa' },
    });
    bindings.bind('revisor', 'claude-obra');
    expect(await lineups.execute(agent)).toStrictEqual({
      ok: true,
      value: { runtime: CLAUDE, connection: 'claude-obra' },
    });
  });

  test('[LINEUP-BUS-U03] a room runs as its lead', async () => {
    const { bindings, lineups } = world();
    bindings.bind('revisor', 'claude-obra');
    expect(await lineups.execute({ subject: { kind: 'room', slug: 'entrega' } })).toStrictEqual({
      ok: true,
      value: { runtime: CLAUDE, connection: 'claude-obra' },
    });
  });

  test('[LINEUP-BUS-U04] without an account of the provider of the agent, or without the agent or the room, nothing runs', async () => {
    const { lineups } = world();
    expect(await lineups.execute({ subject: { kind: 'agent', slug: 'escritor' } })).toStrictEqual({
      ok: false,
      error: {
        code: 'no-account',
        message:
          'Nenhuma conta do codex para conversar com Escritor: conecte uma nas configurações.',
      },
    });
    expect((await lineups.execute({ subject: { kind: 'agent', slug: 'sumido' } })).ok).toBe(false);
    expect((await lineups.execute({ subject: { kind: 'room', slug: 'sumida' } })).ok).toBe(false);
  });

  test('[LINEUP-BUS-U05] a failure reading the bindings comes back as it is', async () => {
    const { lineups } = world({ 'bindings.yaml': BROKEN });
    expect(await lineups.execute({ subject: { kind: 'agent', slug: 'revisor' } })).toStrictEqual({
      ok: false,
      error: BROKEN,
    });
  });

  test('[LINEUP-BUS-U06] in a project, the agent comes from its .verbo and runs as the person chose, else its default', async () => {
    const { lineups } = world();
    const project = root();
    const disk = new FsAdapter('/');
    new DefinitionsRepository(new FsAdapter(root()), disk).write(
      { slug: 'dev', name: 'Dev', description: '', runtime: CODEX, systemPrompt: '' },
      project,
    );
    const opening = { subject: { kind: 'agent' as const, slug: 'dev' }, project };
    expect(await lineups.execute(opening)).toStrictEqual({
      ok: false,
      error: {
        code: 'no-account',
        message: 'Nenhuma conta do codex para conversar com Dev: conecte uma nas configurações.',
      },
    });
    const people = new PeopleRepository(disk);
    people.choose(project, 'ana-souza', 'dev', CLAUDE);
    people.pick(project, 'ana-souza', 'dev', 'claude-casa');
    expect(await lineups.execute(opening)).toStrictEqual({
      ok: true,
      value: { runtime: CLAUDE, connection: 'claude-casa' },
    });
    expect(
      (await lineups.execute({ subject: { kind: 'agent', slug: 'revisor' }, project })).ok,
    ).toBe(false);
  });

  test('[LINEUP-BUS-U07] in a project, an agent with more than one account of its provider is pending until the person picks one', async () => {
    const { bindings, lineups } = world();
    const project = root();
    const disk = new FsAdapter('/');
    new DefinitionsRepository(new FsAdapter(root()), disk).write(
      { slug: 'dev', name: 'Dev', description: '', runtime: CLAUDE, systemPrompt: '' },
      project,
    );
    bindings.bind('dev', 'claude-obra');
    const opening = { subject: { kind: 'agent' as const, slug: 'dev' }, project };
    expect(await lineups.execute(opening)).toStrictEqual({
      ok: false,
      error: {
        code: 'account-pending',
        message:
          'Dev está pendente: você tem mais de uma conta do claude-code. Escolha qual ele usa em Configurações do projeto (botão direito no projeto).',
      },
    });
    new PeopleRepository(disk).pick(project, 'ana-souza', 'dev', 'claude-obra');
    expect(await lineups.execute(opening)).toStrictEqual({
      ok: true,
      value: { runtime: CLAUDE, connection: 'claude-obra' },
    });
  });
});
