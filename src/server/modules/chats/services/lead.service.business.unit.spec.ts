import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { RuntimeService } from '../../connections/services/runtime.service';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { LeadService } from './lead.service';
import { MemberService } from './member.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-lead-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um runtime do harness que chama subagentes (o primeiro do mock). */
const CREW = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'acceptEdits',
  allowedTools: [],
  disallowedTools: [],
};

/** Um runtime do harness que não chama subagentes. */
const ALONE = {
  provider: 'codex',
  model: 'gpt-6-luna',
  reasoningEffort: 'high',
  approvalPolicy: 'never',
  sandbox: 'workspace-write',
};

function agent(slug: string, runtime: Agent['runtime']): Agent {
  return {
    slug,
    name: slug.toUpperCase(),
    description: '',
    runtime,
    systemPrompt: `Seja ${slug}.`,
  };
}

/** Uma sala com o líder `lider`, `perto` no mesmo harness dele e `longe` no outro. */
function setup(lead: Agent['runtime']) {
  const config = folder();
  const disk = new FsAdapter('/');
  const definitions = new DefinitionsRepository(new FsAdapter(config), disk);
  definitions.write(agent('lider', lead));
  definitions.write(agent('perto', lead));
  definitions.write(agent('longe', lead === CREW ? ALONE : CREW));
  const plans = new PlansRepository(new FsAdapter(config), disk);
  plans.write({
    slug: 'sala',
    name: 'Sala',
    description: '',
    lead: 'lider',
    members: ['lider', 'perto', 'longe'],
    links: [],
    brief: 'Entregar.',
  });
  const mine = new MineService(new PersonService(new FixedGit([])), new PeopleRepository(disk));
  const runtimes = new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' }));
  return new LeadService(plans, new MemberService(new CastService(definitions, mine)), runtimes);
}

describe('LeadService', () => {
  test('[CHLEAD-BUS-U01] a lead whose harness calls subagents gets the members on the same harness as its crew', () => {
    const lead = setup(CREW).execute('sala', undefined, []);
    expect(lead.ok && lead.value.crew?.map((member) => member.name)).toStrictEqual(['perto']);
    expect(lead.ok && lead.value.instructions).toContain(
      'LONGE não pode ser chamado daqui: faça essa parte você mesmo',
    );
  });

  test('[CHLEAD-BUS-U02] a lead whose harness does not call subagents does every part itself', () => {
    const lead = setup(ALONE).execute('sala', undefined, []);
    expect(lead.ok && lead.value.crew).toBe(undefined);
    expect(lead.ok && lead.value.instructions).toContain(
      'PERTO, LONGE não podem ser chamados daqui',
    );
  });

  test('[CHLEAD-BUS-U03] a room that does not exist is the error', () => {
    expect(setup(CREW).execute('sumida', undefined, []).ok).toBe(false);
  });
});
