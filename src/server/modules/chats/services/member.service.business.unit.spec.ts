import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { GrantsRepository } from '../../approvals/repositories/grants.repository';
import { AuthorityService } from '../../approvals/services/authority.service';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';
import { MemberService } from './member.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-member-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const RIGEL: Agent = {
  slug: 'rigel',
  name: 'Rigel',
  description: 'Implementa.',
  systemPrompt: 'Implemente a tarefa.',
  runtime: {
    provider: 'codex',
    model: 'gpt-5.5',
    reasoningEffort: 'high',
    approvalPolicy: 'never',
    sandbox: 'workspace-write',
  },
};
const SPEC = 'apps/api/old.spec.ts [testes-preservacao] spec apagado';

/** Um projeto com o agente rigel, e o serviço com as aprovações numa pasta privada nova. */
function setup() {
  const project = folder();
  const git = new FixedGit([project]);
  const disk = new FsAdapter('/');
  const definitions = new DefinitionsRepository(new FsAdapter(folder()), disk);
  definitions.write(RIGEL, project);
  const cast = new CastService(
    definitions,
    new MineService(new PersonService(git), new PeopleRepository(disk)),
  );
  const grants = new GrantsRepository(new FsAdapter(folder()));
  grants.add(project, 'verbo/banco', {
    by: 'ana-souza',
    at: '2026-12-03T10:00:00.000Z',
    chat: 'polaris-1',
    items: [SPEC],
  });
  return { project, cast, members: new MemberService(cast, new AuthorityService(git, grants)) };
}

describe('MemberService', () => {
  test('[CHMEMB-BUS-U01] an agent on a branch the person approved items on carries them after its own instructions', () => {
    const { project, members } = setup();
    const agent = members.execute('rigel', project, 'verbo/banco');
    const prompt = agent.ok ? agent.value.systemPrompt : '';
    expect(
      prompt.startsWith('Implemente a tarefa.\n\n## Aprovações da pessoa na branch `verbo/banco`'),
    ).toBe(true);
    expect(prompt).toContain(`  - ${SPEC}`);
  });

  test('[CHMEMB-BUS-U02] on another branch, without a branch or without authority, the agent is the one of the cast', () => {
    const { project, cast, members } = setup();
    const plain = cast.execute('rigel', project);
    expect(members.execute('rigel', project, 'verbo/outra')).toStrictEqual(plain);
    expect(members.execute('rigel', project)).toStrictEqual(plain);
    expect(new MemberService(cast).execute('rigel', project, 'verbo/banco')).toStrictEqual(plain);
    expect(members.execute('nada', project, 'verbo/banco').ok).toBe(false);
  });
});
