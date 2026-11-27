import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { GetService } from './get.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-get-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('GetService', () => {
  test('[AGGETS-BUS-U01] answers the agent of the file', () => {
    const dir = root();
    mkdirSync(join(dir, 'agents'));
    mkdirSync(join(dir, 'agents/reviewer'), { recursive: true });
    writeFileSync(
      join(dir, 'agents/reviewer/agent.md'),
      '---\nname: Revisor\nruntime:\n  provider: claude-code\n  model: opus\n  effort: max\n  permissionMode: default\n---\n\nRevise.\n',
    );
    expect(
      new GetService(new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'))).execute(
        'reviewer',
      ),
    ).toStrictEqual({
      ok: true,
      value: {
        name: 'Revisor',
        description: '',
        runtime: {
          provider: 'claude-code',
          model: 'opus',
          effort: 'max',
          permissionMode: 'default',
          allowedTools: [],
          disallowedTools: [],
        },
        slug: 'reviewer',
        systemPrompt: 'Revise.\n',
      },
    });
  });

  test('[AGGETS-BUS-U02] an agent without a file is not found', () => {
    expect(
      new GetService(new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/'))).execute(
        'ghost',
      ),
    ).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'agents/ghost/agent.md não existe.' },
    });
  });
});
