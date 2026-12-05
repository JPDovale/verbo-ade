import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';
import { SeatService } from './seat.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-seat-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const DEV: Agent = {
  slug: 'dev',
  name: 'Dev',
  description: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'acceptEdits',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: '',
};

const BROKEN = { code: 'io-failed', message: 'disco cheio' };

/** Duas contas do Claude Code nesta máquina; a pessoa do projeto é Ana Souza. */
function world(failures: Readonly<Record<string, typeof BROKEN>> = {}) {
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  registry.add({ id: 'claude-obra', provider: 'claude-code', label: 'Obra', auth: 'subscription' });
  const bindings = new BindingsRepository(new FaultyMock(new FsAdapter(secret), failures));
  const people = new PeopleRepository(new FsAdapter('/'));
  const mine = new MineService(new PersonService(new GitMock([])), people);
  return { bindings, people, seats: new SeatService(bindings, registry, mine) };
}

describe('SeatService', () => {
  test('[SEATSV-BUS-U01] outside a project, the account bound on this machine, else the first of the provider', async () => {
    const { bindings, seats } = world();
    expect(await seats.execute(DEV)).toStrictEqual({ ok: true, value: 'claude-casa' });
    bindings.bind('dev', 'claude-obra');
    expect(await seats.execute(DEV)).toStrictEqual({ ok: true, value: 'claude-obra' });
  });

  test('[SEATSV-BUS-U02] in a project, the account the person picked, else pending', async () => {
    const { people, seats } = world();
    const project = root();
    expect(await seats.execute(DEV, project)).toStrictEqual({
      ok: false,
      error: {
        code: 'account-pending',
        message:
          'Dev está pendente: você tem mais de uma conta do claude-code. Escolha qual ele usa em Configurações do projeto (botão direito no projeto).',
      },
    });
    people.pick(project, 'ana-souza', 'dev', 'claude-obra');
    expect(await seats.execute(DEV, project)).toStrictEqual({ ok: true, value: 'claude-obra' });
  });

  test('[SEATSV-BUS-U03] without an account of the provider, nothing runs', async () => {
    const { seats } = world();
    const codex: Agent = {
      ...DEV,
      runtime: {
        provider: 'codex',
        model: 'gpt-5.5',
        reasoningEffort: 'high',
        approvalPolicy: 'never',
        sandbox: 'workspace-write',
      },
    };
    expect(await seats.execute(codex)).toStrictEqual({
      ok: false,
      error: {
        code: 'no-account',
        message: 'Nenhuma conta do codex para conversar com Dev: conecte uma nas configurações.',
      },
    });
  });

  test('[SEATSV-BUS-U04] a failure reading the bindings comes back as it is', async () => {
    const { seats } = world({ 'bindings.yaml': BROKEN });
    expect(await seats.execute(DEV)).toStrictEqual({ ok: false, error: BROKEN });
  });
});
