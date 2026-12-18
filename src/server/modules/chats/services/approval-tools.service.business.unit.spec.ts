import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { FixedMock as FixedHome } from '../../../shared/providers/home/mocks/fixed.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { TurnsRepository } from '../repositories/turns.repository';
import { PersonService } from '../../projects/services/person.service';
import { GrantsRepository } from '../../approvals/repositories/grants.repository';
import { ApprovalToolsService } from './approval-tools.service';
import { GrantService } from './grant.service';
import { ScopeService } from '../../approvals/services/scope.service';
import { AskService } from './ask.service';
import { DeadlineService } from './deadline.service';
import { StopService } from './stop.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const LOJA = '/projetos/loja';
const AT = '2026-12-03T10:00:00.000Z';
const SPEC = 'apps/api/src/old.spec.ts [testes-preservacao] spec apagado';
const LOCK =
  'pnpm-lock.yaml [dependencias-versao-exata] lockfile mudou sem mudança de dependência declarada';
const BRANCHES = { all: ['features', 'feat/banco', 'feat/conquistas'], current: 'features' };
const RECORDED =
  'A aprovação está registrada: os evals da branch recebem esses itens como aprovados, e os agentes que trabalham nela os veem como autorização da pessoa. Ela vale só para esses itens; um item novo precisa de outro pedido.';
const NONE = 'ana-souza não aprovou nenhum item na branch feat/banco.';

/** O chat de Polaris na raiz do projeto, e o mesmo numa cópia de trabalho da branch do banco. */
const CHAT: Chat = {
  id: 'polaris-1',
  title: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  createdAt: '2026-12-01T22:00:00.000Z',
  project: LOJA,
};
const IN_WORKTREE: Chat = {
  ...CHAT,
  worktree: { path: `${LOJA}-banco`, branch: 'feat/banco', from: 'features' },
};

/** Um agente do projeto, com a opção de pedir aprovações como tarefa delegada dada. */
function agentOf(slug: string, option: Pick<Agent, 'requestApproval'>): Agent {
  return {
    name: slug,
    description: '',
    runtime: CHAT.runtime,
    slug,
    systemPrompt: 'Você implementa.',
    ...option,
  };
}

/** A tarefa delegada por Polaris ao agente dado, na cópia de trabalho da branch do banco. */
function delegated(slug: string): Chat {
  return {
    ...IN_WORKTREE,
    id: 'dev-1',
    parent: 'polaris-1',
    subject: { kind: 'agent', slug },
  };
}

/** Uma pasta nova, apagada no fim do caso. */
function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-approval-tools-'));
  roots.push(dir);
  return dir;
}

/**
 * A ferramenta montada como no servidor, com o git dado; as aprovações, numa pasta privada nova; a
 * `.verbo` do projeto, numa pasta nova, com o agente `dev` (que pede aprovações), o `revisor` (com a
 * opção desligada), o `leitor` (sem ela) e o `quebrado` (um `agent.md` inválido).
 */
function setup(git = new FixedGit([LOJA], 'Ana Souza', BRANCHES)) {
  const shelf = folder();
  const turns = new TurnsRepository();
  const approvals = new GrantsRepository(new FsAdapter(folder()));
  const definitions = new DefinitionsRepository(
    new FsAdapter(folder()),
    new FsAdapter('/'),
    new FixedHome({ [LOJA]: shelf }),
  );
  definitions.write(agentOf('dev', { requestApproval: true }), LOJA);
  definitions.write(agentOf('revisor', { requestApproval: false }), LOJA);
  definitions.write(agentOf('leitor', {}), LOJA);
  mkdirSync(join(shelf, '.verbo/agents/quebrado'), { recursive: true });
  writeFileSync(join(shelf, '.verbo/agents/quebrado/agent.md'), '---\nversion: 2\n---\nNada.\n');
  const scope = new ScopeService(git, new PersonService(git));
  const tools = new ApprovalToolsService(
    new AskService(turns, new DeadlineService()),
    scope,
    new GrantService(new FixedClock(AT), approvals),
    definitions,
  );
  return { turns, approvals, tools };
}

/** Pede a aprovação pelo chat dado, com a entrada dada, dentro de um turno dele. */
async function request(w: ReturnType<typeof setup>, chat: Chat, input: Record<string, unknown>) {
  const [tool] = w.tools.execute(chat);
  w.turns.start(chat.id);
  return (await tool?.start(input)) ?? Promise.resolve('sem ferramenta');
}

/** Deixa rodar tudo o que já está na fila das promessas. */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(done);
  });
}

describe('ApprovalToolsService', () => {
  test('[APTOOL-BUS-U01] the person’s chats in a project ask for approvals, and delegated tasks only of an agent with the option: no tool for other delegated tasks, subagents or chats outside a project', () => {
    const w = setup();
    expect(w.tools.execute(CHAT).map((tool) => tool.name)).toStrictEqual(['request_approval']);
    expect(w.tools.execute(IN_WORKTREE).map((tool) => tool.name)).toStrictEqual([
      'request_approval',
    ]);
    expect(w.tools.execute({ ...IN_WORKTREE, parent: 'polaris-1' })).toStrictEqual([]);
    expect(
      w.tools.execute({ ...IN_WORKTREE, subagent: { caller: 'polaris-1', label: 'parte' } }),
    ).toStrictEqual([]);
    const { project: _project, ...free } = CHAT;
    expect(w.tools.execute(free)).toStrictEqual([]);
    expect(w.tools.execute(delegated('leitor'))).toStrictEqual([]);
    expect(w.tools.execute(delegated('dev')).map((tool) => tool.name)).toStrictEqual([
      'request_approval',
    ]);
  });

  test('[APTOOL-BUS-U02] the person sees the items of the branch and only what she checks is recorded, with who, when and in which chat', async () => {
    const w = setup();
    const answered = request(w, IN_WORKTREE, {
      items: [SPEC, LOCK, SPEC],
      reason: 'o spec cobria a rota que saiu',
    });
    await settle();
    expect(w.turns.pending('polaris-1')).toStrictEqual({
      id: 'ask-1',
      ask: {
        kind: 'approval',
        branch: 'feat/banco',
        items: [SPEC, LOCK],
        reason: 'o spec cobria a rota que saiu',
      },
    });
    expect(w.approvals.list(LOJA, 'feat/banco')).toStrictEqual({ ok: true, value: [] });
    w.turns.answer('polaris-1', 'ask-1', { kind: 'approval', approved: [SPEC] });
    const said = await answered;
    expect(said).toBe(
      [
        `ana-souza aprovou, na branch feat/banco:\n- ${SPEC}`,
        RECORDED,
        `Sem aprovação (continuam reprovando; não contorne):\n- ${LOCK}`,
      ].join('\n\n'),
    );
    expect(w.approvals.list(LOJA, 'feat/banco')).toStrictEqual({
      ok: true,
      value: [
        {
          by: 'ana-souza',
          at: AT,
          chat: 'polaris-1',
          items: [SPEC],
          reason: 'o spec cobria a rota que saiu',
        },
      ],
    });
  });

  test('[APTOOL-BUS-U03] denying, or a turn stopped before the answer, approves nothing', async () => {
    const w = setup();
    const denied = request(w, IN_WORKTREE, { items: [SPEC] });
    await settle();
    w.turns.answer('polaris-1', 'ask-1', { kind: 'approval', approved: [] });
    expect(await denied).toBe(
      `${NONE}\n\nSem aprovação (continuam reprovando; não contorne):\n- ${SPEC}`,
    );
    const stopped = request(w, IN_WORKTREE, { items: [SPEC] });
    await settle();
    new StopService(w.turns).execute('polaris-1');
    expect(await stopped).toBe(
      `${NONE}\n\nSem aprovação (continuam reprovando; não contorne):\n- ${SPEC}`,
    );
    expect(w.approvals.list(LOJA, 'feat/banco')).toStrictEqual({ ok: true, value: [] });
  });

  test('[APTOOL-BUS-U04] an answer naming items that were not asked approves only the asked ones', async () => {
    const w = setup();
    const answered = request(w, IN_WORKTREE, { items: [SPEC] });
    await settle();
    w.turns.answer('polaris-1', 'ask-1', { kind: 'approval', approved: [SPEC, LOCK] });
    await answered;
    expect(w.approvals.list(LOJA, 'feat/banco')).toStrictEqual({
      ok: true,
      value: [{ by: 'ana-souza', at: AT, chat: 'polaris-1', items: [SPEC] }],
    });
  });

  test('[APTOOL-BUS-U05] from the project root the chat names the branch, which must exist there', async () => {
    const w = setup();
    expect(await request(w, CHAT, { items: [SPEC] })).toBe(
      'Esta conversa não tem uma cópia de trabalho: diga a branch (branch) em que os itens valem.',
    );
    expect(await request(w, CHAT, { items: [SPEC], branch: 'feat/nada' })).toBe(
      `A branch feat/nada não existe em ${LOJA}.`,
    );
    const answered = request(w, CHAT, { items: [SPEC], branch: 'feat/conquistas' });
    await settle();
    expect(w.turns.pending('polaris-1')).toStrictEqual({
      id: 'ask-1',
      ask: { kind: 'approval', branch: 'feat/conquistas', items: [SPEC] },
    });
    w.turns.answer('polaris-1', 'ask-1', { kind: 'approval', approved: [SPEC] });
    await answered;
    expect(w.approvals.list(LOJA, 'feat/conquistas')).toStrictEqual({
      ok: true,
      value: [{ by: 'ana-souza', at: AT, chat: 'polaris-1', items: [SPEC] }],
    });
  });

  test('[APTOOL-BUS-U06] without knowing who approves (no user.name), nothing is asked or recorded', async () => {
    const w = setup(new FixedGit([LOJA], null, BRANCHES));
    expect(await request(w, IN_WORKTREE, { items: [SPEC] })).toBe(
      `O git de ${LOJA} não tem user.name: sem saber quem aprova, a aprovação não é registrada.`,
    );
    expect(w.turns.pending('polaris-1')).toBeNull();
    expect(await request(w, IN_WORKTREE, { items: [] })).toBe(
      'Diga os itens a aprovar, como o eval os escreve.',
    );
  });

  test('[APTOOL-BUS-U07] the delegated task of an agent with the option asks in its own chat, and only what the person checks is recorded, in that chat', async () => {
    const w = setup();
    const answered = request(w, delegated('dev'), { items: [SPEC, LOCK] });
    await settle();
    expect(w.turns.pending('dev-1')).toStrictEqual({
      id: 'ask-1',
      ask: { kind: 'approval', branch: 'feat/banco', items: [SPEC, LOCK] },
    });
    expect(w.turns.pending('polaris-1')).toBeNull();
    w.turns.answer('dev-1', 'ask-1', { kind: 'approval', approved: [LOCK] });
    expect(await answered).toBe(
      [
        `ana-souza aprovou, na branch feat/banco:\n- ${LOCK}`,
        RECORDED,
        `Sem aprovação (continuam reprovando; não contorne):\n- ${SPEC}`,
      ].join('\n\n'),
    );
    expect(w.approvals.list(LOJA, 'feat/banco')).toStrictEqual({
      ok: true,
      value: [{ by: 'ana-souza', at: AT, chat: 'dev-1', items: [LOCK] }],
    });
  });

  test('[APTOOL-BUS-U08] a subagent never asks, even of an agent with the option', () => {
    const w = setup();
    expect(
      w.tools.execute({ ...delegated('dev'), subagent: { caller: 'dev-1', label: 'parte' } }),
    ).toStrictEqual([]);
  });

  test('[APTOOL-BUS-U09] a delegated task of an agent that is not in the project, or whose agent.md is invalid, does not ask', () => {
    const w = setup();
    expect(w.tools.execute(delegated('nada'))).toStrictEqual([]);
    expect(w.tools.execute(delegated('quebrado'))).toStrictEqual([]);
  });

  test('[APTOOL-BUS-U10] a delegated task of an agent with the option turned off does not ask', () => {
    const w = setup();
    expect(w.tools.execute(delegated('revisor'))).toStrictEqual([]);
  });

  test('[APTOOL-BUS-U11] a delegated task of a room does not ask, even with the slug of an agent with the option', () => {
    const w = setup();
    expect(
      w.tools.execute({ ...delegated('dev'), subject: { kind: 'room', slug: 'dev' } }),
    ).toStrictEqual([]);
  });

  test('[APTOOL-BUS-U12] a delegated task outside a project does not ask, even of an agent with the option', () => {
    const w = setup();
    const { project: _project, ...free } = delegated('dev');
    expect(w.tools.execute(free)).toStrictEqual([]);
  });
});
