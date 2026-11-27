import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Agent, Runtime } from '../../../../shared/schemas/agent.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { PeopleRepository } from '../repositories/people.repository';
import { CastService } from './cast.service';
import { MineService } from './mine.service';
import { PersonService } from './person.service';

const roots: string[] = [];

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-cast-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const VEGA: Agent = {
  slug: 'vega',
  name: 'Vega',
  description: '',
  systemPrompt: 'Revise.',
  runtime: {
    provider: 'claude-code',
    model: 'sonnet',
    effort: 'low',
    permissionMode: 'plan',
    allowedTools: [],
    disallowedTools: [],
  },
};

const CODEX: Runtime = {
  provider: 'codex',
  model: 'gpt-5.5',
  reasoningEffort: 'high',
  approvalPolicy: 'never',
  sandbox: 'workspace-write',
};

/** A vega na pasta de configuração e na `.verbo` de um projeto. */
function world() {
  const config = project();
  const repo = project();
  const disk = new FsAdapter('/');
  const definitions = new DefinitionsRepository(new FsAdapter(config), disk);
  definitions.write(VEGA);
  definitions.write(VEGA, repo);
  const people = new PeopleRepository(disk);
  const cast = new CastService(
    definitions,
    new MineService(new PersonService(new FixedMock([], 'Ana Souza')), people),
  );
  return { repo, people, cast };
}

describe('CastService', () => {
  test('[PJCSTS-BUS-U01] outside a project, the agent of the config folder runs as its file says', () => {
    expect(world().cast.execute('vega')).toStrictEqual({ ok: true, value: VEGA });
  });

  test('[PJCSTS-BUS-U02] in a project, the person without a choice runs the default runtime', () => {
    const { repo, cast } = world();
    expect(cast.execute('vega', repo)).toStrictEqual({ ok: true, value: VEGA });
  });

  test('[PJCSTS-BUS-U03] in a project, the runtime the person chose replaces the default', () => {
    const { repo, people, cast } = world();
    people.choose(repo, 'ana-souza', 'vega', CODEX);
    expect(cast.execute('vega', repo)).toStrictEqual({
      ok: true,
      value: { ...VEGA, runtime: CODEX },
    });
    expect(cast.execute('vega')).toStrictEqual({ ok: true, value: VEGA });
  });

  test('[PJCSTS-BUS-U04] an agent the project does not have is not found', () => {
    const { repo, cast } = world();
    expect(cast.execute('sirius', repo)).toStrictEqual({
      ok: false,
      error: {
        code: 'not-found',
        message: `${repo.slice(1)}/.verbo/agents/sirius/agent.md não existe.`,
      },
    });
  });
});
