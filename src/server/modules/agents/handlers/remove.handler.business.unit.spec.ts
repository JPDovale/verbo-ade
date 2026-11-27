import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { RemoveService } from '../services/remove.service';
import { RemoveHandler } from './remove.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-remove-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const WRITER =
  '---\nname: Escritor\nruntime:\n  provider: codex\n  model: gpt-5\n  reasoningEffort: low\n  approvalPolicy: never\n  sandbox: read-only\n---\nEscreva.';

function handler(config: string, secret: string): RemoveHandler {
  return new RemoveHandler(
    new RemoveService(
      new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
      new BindingsRepository(new FsAdapter(secret)),
    ),
  );
}

describe('RemoveHandler', () => {
  test('[AGREMH-BUS-U01] removes the agent and its binding, and answers its slug', async () => {
    const config = root();
    const secret = root();
    mkdirSync(join(config, 'agents'));
    mkdirSync(join(config, 'agents/writer'), { recursive: true });
    writeFileSync(join(config, 'agents/writer/agent.md'), WRITER);
    writeFileSync(join(secret, 'bindings.yaml'), 'version: 1\nagents:\n  writer: home\n');
    expect(await handler(config, secret).handle({ slug: 'writer' })).toStrictEqual({
      ok: true,
      value: { slug: 'writer' },
    });
    expect(existsSync(join(config, 'agents/writer/agent.md'))).toBe(false);
    expect(readFileSync(join(secret, 'bindings.yaml'), 'utf8')).toBe('version: 1\nagents: {}\n');
  });

  test('[AGREMH-BUS-U02] an agent that does not exist fails the same way', async () => {
    expect(await handler(root(), root()).handle({ slug: 'ghost' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'agents/ghost/agent.md não existe.' },
    });
  });

  test('[AGREMH-BUS-U03] serves the agents:remove operation', () => {
    expect(handler(root(), root()).contract.channel).toBe('agents:remove');
  });
});
