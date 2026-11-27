import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { RemoveService } from './remove.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-remove-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const WRITER =
  '---\nname: Escritor\nruntime:\n  provider: codex\n  model: gpt-5\n  reasoningEffort: low\n  approvalPolicy: never\n  sandbox: read-only\n---\nEscreva.';

/** A pasta de configuração com o agente writer e a privada com as ligações dadas. */
function folders(bindings: string): { config: string; secret: string; service: RemoveService } {
  const config = root();
  const secret = root();
  mkdirSync(join(config, 'agents'));
  mkdirSync(join(config, 'agents/writer'), { recursive: true });
  writeFileSync(join(config, 'agents/writer/agent.md'), WRITER);
  writeFileSync(join(secret, 'bindings.yaml'), bindings);
  const service = new RemoveService(
    new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
    new BindingsRepository(new FsAdapter(secret)),
  );
  return { config, secret, service };
}

describe('RemoveService', () => {
  test('[AGREMS-BUS-U01] removes the agent and its binding, keeping the others', () => {
    const { config, secret, service } = folders(
      'version: 1\nagents:\n  writer: home\n  reviewer: work\n',
    );
    expect(service.execute('writer')).toStrictEqual({ ok: true, value: 'writer' });
    expect(existsSync(join(config, 'agents/writer/agent.md'))).toBe(false);
    expect(readFileSync(join(secret, 'bindings.yaml'), 'utf8')).toBe(
      'version: 1\nagents:\n  reviewer: work\n',
    );
  });

  test('[AGREMS-BUS-U02] an agent that does not exist is not found and no binding changes', () => {
    const { secret, service } = folders('version: 1\nagents:\n  ghost: home\n');
    expect(service.execute('ghost')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'agents/ghost/agent.md não existe.' },
    });
    expect(readFileSync(join(secret, 'bindings.yaml'), 'utf8')).toBe(
      'version: 1\nagents:\n  ghost: home\n',
    );
  });

  test('[AGREMS-BUS-U03] an invalid bindings.yaml fails the removal after the file is gone', () => {
    const { config, service } = folders('version: 2\nagents: {}\n');
    expect(service.execute('writer')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-bindings',
        message: 'bindings.yaml: version: Invalid input: expected 1',
      },
    });
    expect(existsSync(join(config, 'agents/writer/agent.md'))).toBe(false);
  });

  test('[AGREMS-BUS-U04] the agent of a project leaves its .verbo, and the bindings stay as they are', () => {
    const { secret, service } = folders('version: 1\nagents:\n  writer: codex-casa\n');
    const project = root();
    mkdirSync(join(project, '.verbo/agents/writer'), { recursive: true });
    writeFileSync(join(project, '.verbo/agents/writer/agent.md'), WRITER);
    expect(service.execute('writer', project)).toStrictEqual({ ok: true, value: 'writer' });
    expect(existsSync(join(project, '.verbo/agents/writer'))).toBe(false);
    expect(readFileSync(join(secret, 'bindings.yaml'), 'utf8')).toBe(
      'version: 1\nagents:\n  writer: codex-casa\n',
    );
  });
});
