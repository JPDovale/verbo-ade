import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { SaveService } from '../services/save.service';
import { SaveHandler } from './save.handler';
import { ScriptedMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-save-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const refused: AppError = { code: 'read-only', message: 'Pasta só de leitura.' };

/** Uma pasta em que nada se escreve. */
class ReadOnlyAdapter extends FsAdapter {
  override writeMarkdown(_path: string): Result<string, AppError> {
    return fail(refused);
  }
}

const reviewer: Agent = {
  name: 'Revisor',
  description: '',
  runtime: {
    provider: 'claude-code',
    model: 'sonnet',
    effort: 'medium',
    permissionMode: 'dontAsk',
    allowedTools: ['Read', 'Grep'],
    disallowedTools: [],
  },
  slug: 'reviewer',
  systemPrompt: 'Revise com cuidado.\n',
};

describe('SaveHandler', () => {
  test('[AGSAVH-BUS-U01] writes the agent and answers it', async () => {
    const dir = root();
    const handler = new SaveHandler(
      new SaveService(
        new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')),
        new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
      ),
    );
    expect(await handler.handle(reviewer)).toStrictEqual({ ok: true, value: reviewer });
    expect(readFileSync(join(dir, 'agents/reviewer/agent.md'), 'utf8')).toBe(
      '---\nversion: 2\nname: Revisor\ndescription: ""\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: medium\n  permissionMode: dontAsk\n  allowedTools:\n    - Read\n    - Grep\n  disallowedTools: []\n---\n\nRevise com cuidado.\n',
    );
  });

  test('[AGSAVH-BUS-U02] a write the disk refuses fails the same way', async () => {
    const handler = new SaveHandler(
      new SaveService(
        new DefinitionsRepository(new ReadOnlyAdapter(root()), new FsAdapter('/')),
        new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
      ),
    );
    expect(await handler.handle(reviewer)).toStrictEqual({ ok: false, error: refused });
  });

  test('[AGSAVH-BUS-U03] serves the agents:save operation', () => {
    const handler = new SaveHandler(
      new SaveService(
        new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/')),
        new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
      ),
    );
    expect(handler.contract.channel).toBe('agents:save');
  });

  test('[AGSAVH-BUS-U04] keeps the codename and the star of the avatar in the frontmatter', async () => {
    const dir = root();
    const handler = new SaveHandler(
      new SaveService(
        new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')),
        new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
      ),
    );
    const vega: Agent = {
      ...reviewer,
      slug: 'vega',
      codename: 'Vega',
      avatar: { icon: 'hexagon', color: 'cyan' },
    };
    expect(await handler.handle(vega)).toStrictEqual({ ok: true, value: vega });
    expect(readFileSync(join(dir, 'agents/vega/agent.md'), 'utf8')).toBe(
      '---\nversion: 2\nname: Revisor\ndescription: ""\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: medium\n  permissionMode: dontAsk\n  allowedTools:\n    - Read\n    - Grep\n  disallowedTools: []\ncodename: Vega\navatar:\n  icon: hexagon\n  color: cyan\n---\n\nRevise com cuidado.\n',
    );
  });
});
