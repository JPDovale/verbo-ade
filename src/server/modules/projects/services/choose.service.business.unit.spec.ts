import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PeopleRepository } from '../repositories/people.repository';
import { ChooseService } from './choose.service';
import { PersonService } from './person.service';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-choose-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const VEGA =
  '---\nname: Vega\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: low\n  permissionMode: plan\n---\nRevise.';

/** Um projeto com o agente vega na `.verbo`. */
function project(): string {
  const dir = folder();
  mkdirSync(join(dir, '.verbo/agents/vega'), { recursive: true });
  writeFileSync(join(dir, '.verbo/agents/vega/agent.md'), VEGA);
  return dir;
}

const CODEX: Runtime = {
  provider: 'codex',
  model: 'gpt-5.5',
  reasoningEffort: 'high',
  approvalPolicy: 'never',
  sandbox: 'workspace-write',
};

function service(name: string | null): ChooseService {
  const disk = new FsAdapter('/');
  return new ChooseService(
    new PersonService(new FixedMock([], name)),
    new PeopleRepository(disk),
    new DefinitionsRepository(new FsAdapter(folder()), disk),
    new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
  );
}

describe('ChooseService', () => {
  test('[PJCHOS-BUS-U01] writes the runtime in the file of the person, leaving agent.md as it is', async () => {
    const dir = project();
    expect(await service('Ana Souza').execute(dir, 'vega', CODEX)).toStrictEqual({
      ok: true,
      value: { vega: CODEX },
    });
    expect(existsSync(join(dir, '.verbo/people/ana-souza.yaml'))).toBe(true);
    expect(readFileSync(join(dir, '.verbo/agents/vega/agent.md'), 'utf8')).toBe(VEGA);
  });

  test('[PJCHOS-BUS-U02] without a git user.name, it says how to configure it, and writes nothing', async () => {
    const dir = project();
    expect(await service(null).execute(dir, 'vega', CODEX)).toStrictEqual({
      ok: false,
      error: {
        code: 'no-person',
        message:
          'O git não diz quem você é neste projeto: configure o user.name (git config user.name "Seu Nome").',
      },
    });
    expect(existsSync(join(dir, '.verbo/people'))).toBe(false);
  });

  test('[PJCHOS-BUS-U03] an agent that the project does not have is refused', async () => {
    const dir = project();
    expect(await service('Ana').execute(dir, 'sirius', CODEX)).toStrictEqual({
      ok: false,
      error: {
        code: 'not-found',
        message: `${dir.slice(1)}/.verbo/agents/sirius/agent.md não existe.`,
      },
    });
    expect(existsSync(join(dir, '.verbo/people'))).toBe(false);
  });
});
