import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { ScriptsService } from './scripts.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-scripts-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AGENT =
  '---\nname: Revisor\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: high\n  permissionMode: plan\n---\n\nRevise.\n';

describe('ScriptsService', () => {
  test('[AGSCRS-BUS-U01] the scripts of the evals folder of an agent, by file; an agent that does not exist is the error', () => {
    const dir = root();
    mkdirSync(join(dir, 'agents/revisor/evals'), { recursive: true });
    writeFileSync(join(dir, 'agents/revisor/agent.md'), AGENT);
    writeFileSync(join(dir, 'agents/revisor/evals/lint.sh'), 'pnpm lint\n');
    const service = new ScriptsService(
      new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')),
    );
    expect(service.execute('revisor')).toStrictEqual({
      ok: true,
      value: { scripts: { 'lint.sh': 'pnpm lint\n' } },
    });
    expect(service.execute('sumido').ok).toBe(false);
  });
});
