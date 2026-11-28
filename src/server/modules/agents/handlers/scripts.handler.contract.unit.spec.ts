import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { agentsContract } from '../../../../shared/contracts/agents.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { ScriptsService } from '../services/scripts.service';
import { ScriptsHandler } from './scripts.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-scripts-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const AGENT =
  '---\nname: Revisor\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: high\n  permissionMode: plan\n---\n\nRevise.\n';

/** Um projeto com o agente revisor e um script, e o handler. */
function world() {
  const project = root();
  mkdirSync(join(project, '.verbo/agents/revisor/evals'), { recursive: true });
  writeFileSync(join(project, '.verbo/agents/revisor/agent.md'), AGENT);
  writeFileSync(join(project, '.verbo/agents/revisor/evals/lint.sh'), 'pnpm lint\n');
  const definitions = new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/'));
  return { project, handler: new ScriptsHandler(new ScriptsService(definitions)) };
}

describe('ScriptsHandler (contract)', () => {
  test('[AGSCRH-CTR-U01] serves the scripts operation of the agents contract', () => {
    expect(world().handler.contract).toBe(agentsContract.scripts);
  });

  test('[AGSCRH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const { project, handler } = world();
    expect(await dispatch(handler, { slug: 'revisor', project })).toStrictEqual({
      ok: true,
      value: { scripts: { 'lint.sh': 'pnpm lint\n' } },
    });
  });
});
