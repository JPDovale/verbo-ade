import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import { OwnService } from '../../sandboxes/services/own.service';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import { CreateService } from './create.service';
import { LineupService } from './lineup.service';
import { RecruitService } from './recruit.service';
import { SeatService } from './seat.service';
import { ScriptedMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-recruit-'));
  roots.push(dir);
  return dir;
}

const AT = '2026-12-01T22:00:00.000Z';

const CLAUDE = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: ['Bash'],
  disallowedTools: ['WebFetch'],
} satisfies Runtime;

const CODEX = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'minimal',
  approvalPolicy: 'never',
  sandbox: 'workspace-write',
  networkAccess: true,
} satisfies Runtime;

const ACCOUNTS = [
  { id: 'claude-pessoal', provider: 'claude-code', label: 'Pessoal', auth: 'subscription' },
  { id: 'claude-trabalho', provider: 'claude-code', label: 'Trabalho', auth: 'subscription' },
  { id: 'codex-pessoal', provider: 'codex', label: 'Codex', auth: 'api-key' },
] as const;

/** A conversa que chama, num projeto, ligada à segunda conta do Claude Code. */
const CALLER: Chat = { id: 'pessoa', title: '', runtime: CLAUDE, createdAt: AT, project: '/loja' };

/** O serviço montado como no servidor, com as contas desta máquina. */
function world() {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  ACCOUNTS.forEach((account) => registry.add(account));
  const links = new LinksRepository(new FsAdapter(secret));
  links.link('pessoa', 'claude-trabalho');
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  const mine = new MineService(
    new PersonService(new GitMock([])),
    new PeopleRepository(new FsAdapter('/')),
  );
  const lineup = new LineupService(
    new PlansRepository(new FsAdapter(config), new FsAdapter('/')),
    registry,
    new CastService(new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')), mine),
    new SeatService(new BindingsRepository(new FsAdapter(secret)), registry, mine),
  );
  const records = new RecordsRepository(new FsAdapter(root()));
  const recruit = new RecruitService(
    links,
    new CreateService(transcripts, links, new FixedMock(AT), lineup),
    new OwnService(records),
    new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
  );
  return { recruit, links, transcripts, records };
}

type Part = Parameters<RecruitService['execute']>[1];

/** Como roda o subagente que a conversa recruta para a parte (ou o erro). */
async function runtimeFor(caller: Chat, part: Omit<Part, 'label' | 'task'>): Promise<unknown> {
  const helper = await world().recruit.execute(
    caller,
    { label: 'parte', task: 'x', ...part },
    ACCOUNTS,
  );
  return (helper.ok && helper.value.runtime) || (!helper.ok && helper.error.message);
}

/** Como roda no Codex o subagente de uma conversa do Claude Code com estas permissões. */
function codex(permissionMode: (typeof CLAUDE)['permissionMode']): Promise<unknown> {
  return runtimeFor({ ...CALLER, runtime: { ...CLAUDE, permissionMode } }, { provider: 'codex' });
}

/** Como roda no Claude Code o subagente de uma conversa do Codex com estas aprovações e sandbox. */
function claude(runtime: Partial<typeof CODEX>): Promise<unknown> {
  return runtimeFor({ ...CALLER, runtime: { ...CODEX, ...runtime } }, { provider: 'claude-code' });
}

describe('RecruitService', () => {
  test('[RECRUT-BUS-U01] on the Codex, a subagent of Claude Code is as free as its caller, never more', async () => {
    const base = { provider: 'codex', model: 'gpt-6.2-sol', reasoningEffort: 'medium' };
    expect(await codex('bypassPermissions')).toStrictEqual({
      ...base,
      approvalPolicy: 'never',
      sandbox: 'danger-full-access',
    });
    expect(await codex('plan')).toStrictEqual({
      ...base,
      approvalPolicy: 'never',
      sandbox: 'read-only',
    });
    expect(await codex('auto')).toStrictEqual({
      ...base,
      approvalPolicy: 'never',
      sandbox: 'workspace-write',
    });
    expect(await codex('dontAsk')).toStrictEqual({
      ...base,
      approvalPolicy: 'never',
      sandbox: 'workspace-write',
    });
    expect(await codex('acceptEdits')).toStrictEqual({
      ...base,
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
    });
    expect(await codex('default')).toStrictEqual({
      ...base,
      approvalPolicy: 'untrusted',
      sandbox: 'workspace-write',
    });
  });

  test('[RECRUT-BUS-U02] on Claude Code, a subagent of the Codex is as free as its caller, never more', async () => {
    const base = {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'medium',
      allowedTools: [],
      disallowedTools: [],
    };
    expect(await claude({ sandbox: 'danger-full-access' })).toStrictEqual({
      ...base,
      permissionMode: 'bypassPermissions',
    });
    expect(await claude({})).toStrictEqual({ ...base, permissionMode: 'acceptEdits' });
    expect(await claude({ sandbox: 'read-only' })).toStrictEqual({
      ...base,
      permissionMode: 'plan',
    });
    expect(await claude({ approvalPolicy: 'on-request' })).toStrictEqual({
      ...base,
      permissionMode: 'default',
    });
  });

  test('[RECRUT-BUS-U03] on the caller’s provider it keeps every permission and changes only the model and the effort it was given', async () => {
    expect(await runtimeFor(CALLER, { model: 'claude-haiku-5-5', effort: 'low' })).toStrictEqual({
      ...CLAUDE,
      model: 'claude-haiku-5-5',
      effort: 'low',
    });
    expect(await runtimeFor({ ...CALLER, runtime: CODEX }, {})).toStrictEqual({
      ...CODEX,
      reasoningEffort: 'low',
    });
    expect(
      await runtimeFor({ ...CALLER, runtime: { ...CLAUDE, model: 'claude-opus-4-7' } }, {}),
    ).toStrictEqual({ ...CLAUDE, model: 'claude-opus-4-7' });
  });

  test('[RECRUT-BUS-U04] a model the provider does not offer, a provider with no account or an account of another provider is refused', async () => {
    expect(await runtimeFor(CALLER, { model: 'gpt-6.2-sol' })).toBe(
      'O Claude Code não oferece o modelo gpt-6.2-sol: use um dos da descrição.',
    );
    expect(await runtimeFor(CALLER, { account: 'codex-pessoal' })).toBe(
      'A conta codex-pessoal não é do Claude Code: use uma da descrição.',
    );
    const w = world();
    const alone = await w.recruit.execute(
      CALLER,
      { label: 'parte', task: 'x', provider: 'codex' },
      ACCOUNTS.filter((account) => account.provider === 'claude-code'),
    );
    expect(alone).toStrictEqual({
      ok: false,
      error: {
        code: 'no-account',
        message: 'Nenhuma conta do Codex está conectada: use um provedor da descrição.',
      },
    });
  });

  test('[RECRUT-BUS-U05] the subagent takes the chosen account, else the caller’s on the same provider, else the first of the provider', async () => {
    const w = world();
    const chosen = await w.recruit.execute(
      CALLER,
      { label: 'a', task: 'x', account: 'claude-pessoal' },
      ACCOUNTS,
    );
    const same = await w.recruit.execute(CALLER, { label: 'b', task: 'x' }, ACCOUNTS);
    w.links.link('pessoa', 'codex-pessoal');
    const first = await w.recruit.execute(CALLER, { label: 'c', task: 'x' }, ACCOUNTS);
    const ids = [chosen, same, first].map((one) => one.ok && one.value.id);
    expect(ids).toStrictEqual(['2026-12-01-t1', '2026-12-01-t2', '2026-12-01-t3']);
    expect(ids.map((id) => w.links.find(String(id)))).toStrictEqual([
      { ok: true, value: 'claude-pessoal' },
      { ok: true, value: 'claude-trabalho' },
      { ok: true, value: 'claude-pessoal' },
    ]);
  });

  test('[RECRUT-BUS-U06] the subagent works where the caller does: its copy, else the worktree it created to iterate, else the project root', async () => {
    const w = world();
    const copy = { path: '/copias/loja-t1', branch: 'verbo/loja', from: 'main' };
    const worktreeOf = async (caller: Chat) => {
      const helper = await w.recruit.execute(caller, { label: 'parte', task: 'x' }, ACCOUNTS);
      const chat = helper.ok && w.transcripts.read(helper.value.id);
      return chat && chat.ok && [chat.value.project, chat.value.worktree];
    };
    expect(await worktreeOf({ ...CALLER, worktree: copy })).toStrictEqual(['/loja', copy]);
    expect(await worktreeOf(CALLER)).toStrictEqual(['/loja', undefined]);
    w.records.put({
      id: 'iteracao-t1',
      project: '/loja',
      name: 'Iteração',
      path: '/copias/iteracao-t1',
      from: 'main',
      branch: 'verbo/iteracao',
      ports: {},
      open: null,
      prepared: false,
      created: AT,
      kind: 'task',
      chat: 'pessoa',
    });
    expect(await worktreeOf(CALLER)).toStrictEqual([
      '/loja',
      { path: '/copias/iteracao-t1', branch: 'verbo/iteracao', from: 'main' },
    ]);
  });
});
