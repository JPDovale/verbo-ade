import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { BindService } from './bind.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A pasta de configuração com o agente `revisor` (Claude Code) e a privada com duas contas. */
function machine(): {
  dir: string;
  definitions: DefinitionsRepository;
  registry: RegistryRepository;
  bindings: BindingsRepository;
} {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-bind-'));
  dirs.push(dir);
  const definitions = new DefinitionsRepository(
    new FsAdapter(join(dir, 'config')),
    new FsAdapter('/'),
  );
  definitions.write({
    slug: 'revisor',
    name: 'Revisor',
    description: '',
    runtime: {
      provider: 'claude-code',
      model: 'opus',
      effort: 'high',
      permissionMode: 'plan',
      allowedTools: [],
      disallowedTools: [],
    },
    systemPrompt: 'Revise.',
  });
  const documents = new FsAdapter(join(dir, 'private'));
  const registry = new RegistryRepository(documents);
  registry.add({
    id: 'claude-code-pessoal',
    provider: 'claude-code',
    label: 'Pessoal',
    auth: 'subscription',
  });
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  return { dir, definitions, registry, bindings: new BindingsRepository(documents) };
}

const denied = { code: 'denied', message: 'Sem permissão.' };

describe('BindService', () => {
  test('[CNBINS-BUS-U01] binds an agent to an account of its provider', () => {
    const { definitions, registry, bindings } = machine();
    const service = new BindService(definitions, registry, bindings);
    expect(service.execute({ agent: 'revisor', connection: 'claude-code-pessoal' })).toStrictEqual({
      ok: true,
      value: { agent: 'revisor', connection: 'claude-code-pessoal' },
    });
    expect(bindings.all()).toStrictEqual({ ok: true, value: { revisor: 'claude-code-pessoal' } });
  });

  test('[CNBINS-BUS-U02] null unbinds the agent without looking at the accounts', () => {
    const { dir, definitions, registry, bindings } = machine();
    new BindService(definitions, registry, bindings).execute({
      agent: 'revisor',
      connection: 'claude-code-pessoal',
    });
    const broken = new RegistryRepository(
      new FaultyMock(new FsAdapter(join(dir, 'private')), { 'connections.yaml': denied }),
    );
    const service = new BindService(definitions, broken, bindings);
    expect(service.execute({ agent: 'revisor', connection: null })).toStrictEqual({
      ok: true,
      value: { agent: 'revisor', connection: null },
    });
    expect(bindings.all()).toStrictEqual({ ok: true, value: {} });
  });

  test('[CNBINS-BUS-U03] an unknown agent fails and binds nothing', () => {
    const { definitions, registry, bindings } = machine();
    const service = new BindService(definitions, registry, bindings);
    expect(service.execute({ agent: 'fantasma', connection: 'claude-code-pessoal' })).toStrictEqual(
      {
        ok: false,
        error: { code: 'not-found', message: 'agents/fantasma/agent.md não existe.' },
      },
    );
    expect(bindings.all()).toStrictEqual({ ok: true, value: {} });
  });

  test('[CNBINS-BUS-U04] an unknown account fails and binds nothing', () => {
    const { definitions, registry, bindings } = machine();
    const service = new BindService(definitions, registry, bindings);
    expect(service.execute({ agent: 'revisor', connection: 'claude-code-outra' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "claude-code-outra".' },
    });
    expect(bindings.all()).toStrictEqual({ ok: true, value: {} });
  });

  test('[CNBINS-BUS-U05] refuses an account of another provider', () => {
    const { definitions, registry, bindings } = machine();
    const service = new BindService(definitions, registry, bindings);
    expect(service.execute({ agent: 'revisor', connection: 'codex-trabalho' })).toStrictEqual({
      ok: false,
      error: {
        code: 'provider-mismatch',
        message: 'O agente revisor roda no claude-code, e a conta codex-trabalho é do codex.',
      },
    });
    expect(bindings.all()).toStrictEqual({ ok: true, value: {} });
  });

  test('[CNBINS-BUS-U06] fails when the bindings cannot be saved', () => {
    const { dir, definitions, registry } = machine();
    const bindings = new BindingsRepository(
      new FaultyMock(new FsAdapter(join(dir, 'private')), { 'bindings.yaml': denied }),
    );
    const service = new BindService(definitions, registry, bindings);
    expect(service.execute({ agent: 'revisor', connection: 'claude-code-pessoal' })).toStrictEqual({
      ok: false,
      error: denied,
    });
  });
});
