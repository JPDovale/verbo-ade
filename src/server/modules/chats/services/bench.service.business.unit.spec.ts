import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as GithubMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { CAPABILITIES } from '../../../../shared/schemas/wire.schema';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { RelayRepository } from '../../browser/repositories/relay.repository';
import { DriveService } from '../../browser/services/drive.service';
import { ToolsService as BrowserToolsService } from '../../browser/services/tools.service';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { PullToolsService as GithubToolsService, type CopiesPort } from './pull-tools.service';
import { BenchService } from './bench.service';

import { YamlAdapter } from '../../../shared/providers/compose/adapters/yaml.adapter';
import { RecordedMock as RecordedDocker } from '../../../shared/providers/containers/mocks/recorded.mock';
import { TableMock } from '../../../shared/providers/ports/mocks/table.mock';
import { ScriptedMock as SupervisorMock } from '../../../shared/providers/supervisor/mocks/scripted.mock';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import { RecipesRepository } from '../../sandboxes/repositories/recipes.repository';
import { PrepareService } from '../../sandboxes/services/prepare.service';
import { PlanService } from '../../sandboxes/services/plan.service';
import { LeaseService } from '../../sandboxes/services/lease.service';
import { LaunchService } from '../../sandboxes/services/launch.service';
import { StageService } from '../../sandboxes/services/stage.service';
import { CopyService } from '../../sandboxes/services/copy.service';
import { IsolateService } from '../../sandboxes/services/isolate.service';
import { RunService } from '../../sandboxes/services/run.service';
import { StartService as SandboxStartService } from '../../sandboxes/services/start.service';
import { StopService as SandboxStopService } from '../../sandboxes/services/stop.service';
import { ViewService as SandboxViewService } from '../../sandboxes/services/view.service';
import { ToolsService as SandboxToolsService } from '../../sandboxes/services/tools.service';

import { LookService } from '../../sandboxes/services/look.service';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { RenameService } from './rename.service';
import { ReadService } from './read.service';
import { DossierService } from './dossier.service';

import { CreateService as SandboxCreateService } from '../../sandboxes/services/create.service';
import { ChooseService } from '../../sandboxes/services/choose.service';
import { SelectService } from '../../sandboxes/services/select.service';
import { RegisterService } from '../../sandboxes/services/register.service';
import { GlanceService } from '../../sandboxes/services/glance.service';
import { HealthService } from '../../sandboxes/services/health.service';
import { RiseService } from '../../sandboxes/services/rise.service';
import { SwitchService } from '../../sandboxes/services/switch.service';
import { MemoryMock as MemoryLog } from '../../../shared/providers/log/mocks/memory.mock';
/** As cópias (o rename e os registros), sem nenhuma cópia nem chat registrado. */
function renames(): CopiesPort {
  const records = new RecordsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-sandboxes')));
  const chats = new TranscriptsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-chats')));
  return { rename: new RenameService(records, new GitMock([]), chats), records };
}

/** A leitura das conversas, sem nenhuma conversa gravada. */
function readings(): DossierService {
  return new DossierService(
    new ReadService(new TranscriptsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-chats')))),
  );
}

/** As ferramentas de sandbox, sem nenhum sandbox registrado: nenhum chat daqui trabalha numa cópia. */
function sandboxTools(): SandboxToolsService {
  const disk = new FsAdapter('/');
  const records = new RecordsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-sandboxes')));
  const runs = new RunsRepository();
  const view = new SandboxViewService(runs);
  const compose = new YamlAdapter();
  const ports = new TableMock();
  const docker = new RecordedDocker();
  const plans = new PlanService(new RecipesRepository(disk), disk, compose);
  const lease = new LeaseService(records, ports, docker, new MemoryLog());
  const prepare = new PrepareService(records, plans, lease, runs);
  const stage = new StageService(
    new CopyService(disk, runs),
    new IsolateService(disk, compose, docker),
  );
  const run = new RunService(runs, new SupervisorMock(), ports);
  const launch = new LaunchService(records, runs, stage, run);
  const look = new LookService(records, runs, view, plans);
  const stop = new SandboxStopService(records, runs, view, docker);
  const register = new RegisterService(
    records,
    new GitMock([]),
    new FsAdapter(join(tmpdir(), 'verbo-sem-sandboxes')),
    new FixedMock(),
  );
  const start = new SandboxStartService(prepare, launch, view, new MemoryLog());
  const clock = new FixedMock();
  const change = new SwitchService(
    new ChooseService(register, new SelectService(records, plans)),
    look,
    stop,
    clock,
  );
  const health = new HealthService(records, plans, ports, runs);
  const create = new SandboxCreateService(register, start, view);
  const rise = new RiseService(create, look, health, clock);
  return new SandboxToolsService(new GlanceService(look, health), change, rise, stop);
}

const CHAT: Chat = {
  id: 'livre',
  title: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-sonnet-5-5',
    effort: 'medium',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  createdAt: '2026-11-28T12:00:00.000Z',
};

function bench(relay: RelayRepository): BenchService {
  return new BenchService(
    new GithubToolsService(
      new AccountsRepository(new FsAdapter(join(tmpdir(), 'verbo-sem-github')), new GithubMock()),
      new GithubMock(),
      renames(),
      { known: { forget: () => null }, clock: new FixedMock(), log: new MemoryLog() },
    ),
    new BrowserToolsService(relay, new DriveService(relay, new FixedMock())),
    sandboxTools(),
    readings(),
  );
}

describe('BenchService', () => {
  test('[BENCH-BUS-U01] a chat outside a project, with no interface open, takes nothing from the bench', () => {
    expect(bench(new RelayRepository(new TransportMock())).execute(CHAT)).toStrictEqual([]);
  });

  test('[BENCH-BUS-U02] with an interface offering the browser, the chat takes the browser tools', () => {
    const transport = new TransportMock();
    const relay = new RelayRepository(transport);
    transport.arrive(CAPABILITIES.pilot, 'ui-1');
    const names = bench(relay)
      .execute(CHAT)
      .map((tool) => tool.name);
    expect(names.length).toBe(11);
    expect(names[0]).toBe('browser_tabs');
  });
});
