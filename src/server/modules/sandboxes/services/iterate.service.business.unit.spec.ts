import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { RunsRepository } from '../../metrics/repositories/runs.repository';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { BranchesService } from '../../projects/services/branches.service';
import { RecordsRepository } from '../repositories/records.repository';
import { AssignService } from './assign.service';
import { CheckoutService } from './checkout.service';
import { IterateService } from './iterate.service';
import { OwnService } from './own.service';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';
import { BeginService } from '../../metrics/services/begin.service';
import { StartService } from '../../metrics/services/start.service';
import { IterateService as MetricsIterateService } from '../../metrics/services/iterate.service';
import { IteratingService } from '../../metrics/services/iterating.service';
import { AttributeService } from '../../metrics/services/attribute.service';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';

/** O começo, a iteração e o vínculo das execuções das métricas, sobre o mesmo registro e relógio. */
function tracking(runs: RunsRepository, clock: ClockProvider) {
  const begin = new BeginService(runs, clock);
  return {
    start: new StartService(begin, runs, clock),
    iterate: new MetricsIterateService(begin, runs, clock),
    iterating: new IteratingService(runs),
    attribute: new AttributeService(runs),
  };
}

const AT = '2026-12-01T10:00:00.000Z';
const TASK = 'a'.repeat(32);
const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-iterate-'));
  roots.push(dir);
  return dir;
}

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** Um projeto, a pasta das cópias, os registros e as métricas (onde a iteração começa). */
function world() {
  const repo = folder();
  const copies = folder();
  const git = new FixedMock([repo], 'Ana Souza', { all: ['main'], current: 'main' });
  const records = new RecordsRepository(new FsAdapter(folder()));
  const assign = new AssignService(
    git,
    new BranchesService(git, new ManifestsRepository(new FsAdapter('/'))),
    new CheckoutService(git, new FsAdapter(copies), new FixedClock(AT)),
    records,
  );
  const runsClock = new ScriptedMock(AT, [TASK]);
  const runs = new RunsRepository(new FsAdapter(folder()), new FsAdapter('/'), runsClock);
  const track = tracking(runs, runsClock);
  const service = new IterateService(
    assign,
    new OwnService(records),
    track.iterate,
    new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
  );
  return { repo, copies, git, records, service, runs, track };
}

/** O chat da pessoa no projeto, fora de uma worktree. */
function person(project: string): Chat {
  return {
    id: 'pessoa',
    title: '',
    createdAt: AT,
    project,
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    },
  };
}

const HINT =
  'Trabalhe nela pelos caminhos absolutos (a pasta desta conversa continua a do projeto). Para subir a aplicação dela, use sandbox_start com `path` igual a essa pasta.';

describe('IterateService', () => {
  test('[SBITRS-BUS-U01] only the person’s chat in a project, outside a worktree, gets create_worktree (no delegated task, no subagent)', () => {
    const { repo, service } = world();
    const chat = person(repo);
    const copy = { path: '/copias/x', branch: 'verbo/x', from: 'main' };
    expect(service.execute(chat).map((tool) => tool.name)).toStrictEqual(['create_worktree']);
    expect(service.execute({ ...chat, project: undefined })).toStrictEqual([]);
    expect(service.execute({ ...chat, parent: 'outro' })).toStrictEqual([]);
    expect(service.execute({ ...chat, subagent: { caller: 'outro', label: 'x' } })).toStrictEqual(
      [],
    );
    expect(service.execute({ ...chat, worktree: copy })).toStrictEqual([]);
  });

  test('[SBITRS-BUS-U02] creates a worktree of the chat on a new branch, starts the iteration, and gives the same one again', async () => {
    const { repo, copies, git, records, service, runs, track } = world();
    const [tool] = service.execute(person(repo));
    const path = join(copies, 'filtro-de-datas-t1');
    expect(await tool?.start({ name: 'Filtro de datas' })).toBe(
      `Worktree criada: ${path} (branch verbo/filtro-de-datas, saída de main).\n${HINT}`,
    );
    expect(await tool?.start({ name: 'Outra coisa' })).toBe(
      `Esta conversa já tem uma worktree: ${path} (branch verbo/filtro-de-datas, saída de main).\n${HINT}`,
    );
    expect(runs.taskOf('pessoa')).toBe(TASK);
    expect(track.iterating.execute(person(repo))).toBe(true);
    expect(git.syncs).toStrictEqual([{ folder: repo, base: 'main' }]);
    const all = records.all();
    expect(all.ok && all.value.map(({ path: at, kind, chat }) => [at, kind, chat])).toStrictEqual([
      [path, 'task', 'pessoa'],
    ]);
  });

  test('[SBITRS-BUS-U03] without a name, or when the worktree does not come out, nothing starts', async () => {
    const { repo, service, track } = world();
    const [tool] = service.execute(person(repo));
    expect(await tool?.start({ name: 'x' })).toBe(
      'Dê em `name` o que a iteração entrega, em poucas palavras (ao menos 3 letras).',
    );
    const [lost] = service.execute(person('/fora'));
    expect(await lost?.start({ name: 'Filtro de datas' })).toBe(
      'A worktree não foi criada: /fora não está num repositório git.',
    );
    expect(track.iterating.execute(person(repo))).toBe(false);
  });
});
