import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { SaveService } from './save.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-save-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const writer: Agent = {
  name: 'Escritor',
  description: 'Escreve docs.',
  runtime: {
    provider: 'codex',
    model: 'gpt-5',
    reasoningEffort: 'high',
    approvalPolicy: 'on-request',
    sandbox: 'workspace-write',
  },
  slug: 'writer',
  systemPrompt: 'Escreva.',
};

describe('SaveService', () => {
  test('[AGSAVS-BUS-U01] writes the file of the agent and answers it', () => {
    const dir = root();
    const service = new SaveService(
      new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')),
    );
    expect(service.execute(writer)).toStrictEqual({ ok: true, value: writer });
    expect(readFileSync(join(dir, 'agents/writer/agent.md'), 'utf8')).toBe(
      '---\nname: Escritor\ndescription: Escreve docs.\nruntime:\n  provider: codex\n  model: gpt-5\n  reasoningEffort: high\n  approvalPolicy: on-request\n  sandbox: workspace-write\n---\n\nEscreva.',
    );
  });

  test('[AGSAVS-BUS-U02] saving again replaces the file', () => {
    const dir = root();
    const repository = new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'));
    const service = new SaveService(repository);
    service.execute(writer);
    expect(service.execute({ ...writer, systemPrompt: 'Escreva menos.' })).toStrictEqual({
      ok: true,
      value: { ...writer, systemPrompt: 'Escreva menos.' },
    });
    expect(repository.read('writer')).toStrictEqual({
      ok: true,
      value: { ...writer, systemPrompt: 'Escreva menos.' },
    });
  });
});
