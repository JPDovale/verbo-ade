import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { McpServer } from '../../../../shared/schemas/mcp.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { McpsRepository } from '../../connections/repositories/mcps.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { AccountService } from '../../connections/services/account.service';
import { PlansRepository } from '../../rooms/repositories/plans.repository';
import { LinksRepository } from '../repositories/links.repository';
import { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import { BriefService } from './brief.service';
import { DelegateService, type Launch, type Reply } from './delegate.service';
import { CreateService } from './create.service';
import { LineupService } from './lineup.service';
import { ResolveService } from './resolve.service';
import { RetargetService } from './retarget.service';
import { FixedMock as GitMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { PeopleRepository } from '../../projects/repositories/people.repository';
import { CastService } from '../../projects/services/cast.service';
import { MineService } from '../../projects/services/mine.service';
import { PersonService } from '../../projects/services/person.service';

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

const CODEX = {
  provider: 'codex' as const,
  model: 'gpt-5.5',
  reasoningEffort: 'high' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'workspace-write' as const,
};

const GITHUB: McpServer = { name: 'github', transport: 'http', url: 'https://gh.dev', headers: {} };
const FIGMA: McpServer = { name: 'figma', transport: 'http', url: 'https://fg.dev', headers: {} };

const AT = '2026-11-27T09:00:00.000Z';

/**
 * Os chats de tarefas delegadas (o id, o agente e quem delegou): `revisao` (o revisor, pela pessoa
 * no `livre`), `escrita` (o escritor, pelo revisor da `revisao`) e `rascunho` (o escritor, pela
 * pessoa no `livre`).
 */
const DELEGATED = [
  ['revisao', 'revisor', 'livre'],
  ['escrita', 'escritor', 'revisao'],
  ['rascunho', 'escritor', 'livre'],
] as const;

/** O que a ferramenta diz sobre o contexto e sobre continuar uma conversa. */
const CONTEXT =
  'O agente não vê esta conversa: escreva a tarefa completa, com todo o contexto de que ele precisa. Para mandar mais uma mensagem a um agente que você já chamou, passe em `conversation` o id que a chamada deu.';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-brief-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um chat que não começa o turno (já está respondendo). */
const refusing: Launch = () => ({
  ok: false,
  error: { code: 'busy', message: 'Este chat já está respondendo.' },
});

/**
 * Uma conta do Claude Code com dois MCPs; o `revisor` (só com o github), o `escritor` (Claude Code)
 * e o `tradutor` (Codex, sem conta); a sala `entrega`, liderada pelo `revisor`; e os chats `livre`,
 * `solto` (Codex), `agente` (com o revisor) e `sala` (com a entrega), todos na conta.
 */
function world() {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  registry.add({ id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' });
  const definitions = new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/'));
  definitions.write({
    slug: 'revisor',
    name: 'Revisor',
    description: 'Revisa o código.',
    runtime: CLAUDE,
    mcp: [{ server: 'github' }],
    systemPrompt: 'Revise com cuidado.',
  });
  definitions.write({
    slug: 'escritor',
    name: 'Escritor',
    description: '',
    runtime: CLAUDE,
    systemPrompt: 'Escreva.',
  });
  definitions.write({
    slug: 'tradutor',
    name: 'Tradutor',
    description: 'Traduz.',
    runtime: { ...CODEX },
    systemPrompt: '',
  });
  const plans = new PlansRepository(new FsAdapter(config), new FsAdapter('/'));
  plans.write({
    slug: 'entrega',
    name: 'Entrega',
    description: 'Do código ao release.',
    lead: 'revisor',
    members: ['revisor', 'escritor', 'tradutor'],
    links: [
      { from: 'revisor', to: 'escritor', kind: 'call' },
      { from: 'escritor', to: 'revisor', kind: 'report' },
    ],
    brief: 'Entregar a versão.',
  });
  plans.write({
    slug: 'oficina',
    name: 'Oficina',
    description: '',
    lead: 'escritor',
    members: ['escritor', 'revisor'],
    links: [],
    brief: '',
  });
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  const links = new LinksRepository(new FsAdapter(secret));
  transcripts.save({ id: 'livre', title: '', runtime: CLAUDE, createdAt: AT });
  transcripts.save({ id: 'solto', title: '', runtime: CODEX, createdAt: AT });
  transcripts.save({
    id: 'agente',
    title: '',
    runtime: CLAUDE,
    createdAt: AT,
    subject: { kind: 'agent', slug: 'revisor' },
  });
  transcripts.save({
    id: 'sala',
    title: '',
    runtime: CLAUDE,
    createdAt: AT,
    subject: { kind: 'room', slug: 'entrega' },
  });
  links.link('livre', 'claude-casa');
  links.link('solto', 'codex-casa');
  links.link('agente', 'claude-casa');
  links.link('sala', 'claude-casa');
  DELEGATED.map(([id, slug, parent]) =>
    transcripts.save({
      id,
      title: '',
      runtime: CLAUDE,
      createdAt: AT,
      subject: { kind: 'agent', slug },
      parent,
    }),
  );
  DELEGATED.map(([id]) => links.link(id, 'claude-casa'));
  const accounts = new AccountService(
    registry,
    new MemoryMock(),
    new FsAdapter(secret),
    new McpsRepository(new MemoryMock({ 'mcp-claude-casa': JSON.stringify([GITHUB, FIGMA]) })),
  );
  const brief = new BriefService(
    new ResolveService(
      transcripts,
      links,
      accounts,
      new RetargetService(transcripts, links, registry, new FixedMock(AT)),
    ),
    plans,
    new DelegateService(
      definitions,
      plans,
      new CreateService(
        transcripts,
        links,
        new FixedMock(AT),
        new LineupService(
          plans,
          new BindingsRepository(new FsAdapter(secret)),
          registry,
          new CastService(
            definitions,
            new MineService(
              new PersonService(new GitMock([])),
              new PeopleRepository(new FsAdapter('/')),
            ),
          ),
        ),
      ),
      transcripts,
    ),
    new CastService(
      definitions,
      new MineService(new PersonService(new GitMock([])), new PeopleRepository(new FsAdapter('/'))),
    ),
  );
  const launched: (readonly [string, string])[] = [];
  const replies: Result<Reply, AppError>[] = [];
  const launch: Launch = (id, text) => {
    launched.push([id, text]);
    return {
      ok: true,
      value: Promise.resolve(replies.shift() ?? { ok: true, value: { ok: true, text: 'Feito.' } }),
    };
  };
  /** Um turno que nunca termina: quem delega sem esperar responde mesmo assim. */
  const hanging: Launch = (id, text) => {
    launched.push([id, text]);
    return { ok: true, value: new Promise(() => {}) };
  };
  return { brief, launch, hanging, launched, replies, transcripts, registry, links };
}

const DELEGATE = [
  'Quem conversa com a pessoa é você. Divida o trabalho como o fluxo prevê: para cada parte, chame o agente responsável com a ferramenta de agentes, pelo slug dele, passando o contexto de que ele precisa.',
  'Quando o fluxo diz que um agente chama outro, você faz a ponte: chame o segundo com o que o primeiro produziu. Os relatos voltam para você; junte-os e responda à pessoa.',
];

describe('BriefService', () => {
  test('[BRIEF-BUS-U01] a free chat of Claude Code uses every MCP of the account and delegates to any agent, without waiting', () => {
    const { brief, launch } = world();
    const briefed = brief.execute('livre', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.mcp).toStrictEqual([GITHUB, FIGMA]);
    expect(turn && turn.instructions).toBe(undefined);
    expect(turn && turn.crew).toBe(undefined);
    expect(turn && turn.calls?.description).toBe(
      [
        'Passa uma tarefa a um agente do Verbo ADE. O agente trabalha sozinho, num chat próprio que aparece na barra lateral, onde a pessoa acompanha; você não espera por ele. Delegue quando a tarefa (ou uma parte dela) é do papel de um agente, pelo que cada um faz na lista abaixo, ou quando a pessoa pedir. Um agente que coordena outros reparte o trabalho com eles do jeito dele.',
        CONTEXT,
        [
          'Agentes (agent):',
          '- `escritor`: Escritor',
          '- `revisor`: Revisor — Revisa o código.',
          '- `tradutor`: Tradutor — Traduz.',
        ].join('\n'),
      ].join('\n\n'),
    );
  });

  test('[BRIEF-BUS-U02] delegating from the person opens a chat of the agent, sends the task and answers without waiting', async () => {
    const { brief, hanging, launched, transcripts } = world();
    const briefed = brief.execute('livre', undefined, hanging);
    const calls = briefed.ok && briefed.value.brief.calls;
    expect(await (calls && calls.start({ agent: 'revisor', task: 'Revise o PR 12' }))).toBe(
      'Tarefa passada a Revisor (conversation: 2026-11-27-t1). Ele trabalha num chat próprio, na barra lateral, onde a pessoa acompanha. Não espere por ele: termine o seu turno contando à pessoa o que delegou.',
    );
    expect(launched).toStrictEqual([['2026-11-27-t1', 'Revise o PR 12']]);
    expect(transcripts.read('2026-11-27-t1')).toStrictEqual({
      ok: true,
      value: {
        id: '2026-11-27-t1',
        title: '',
        runtime: CLAUDE,
        createdAt: AT,
        subject: { kind: 'agent', slug: 'revisor' },
        parent: 'livre',
      },
    });
  });

  test('[BRIEF-BUS-U03] delegating to someone unknown, that cannot run or that refuses the turn says why', async () => {
    const { brief, launch, launched, registry } = world();
    registry.remove('codex-casa');
    const briefed = brief.execute('livre', undefined, launch);
    const calls = briefed.ok && briefed.value.brief.calls;
    expect(await (calls && calls.start({ agent: 'sumido', task: 'Oi' }))).toBe(
      'Nenhum agente sumido: veja os agentes na descrição.',
    );
    expect(await (calls && calls.start({ agent: 'tradutor', task: 'Oi' }))).toBe(
      'Tradutor não recebeu a tarefa: Nenhuma conta do codex para conversar com Tradutor: conecte uma nas configurações.',
    );
    const refused = brief.execute('livre', undefined, refusing);
    const busy = refused.ok && refused.value.brief.calls;
    expect(await (busy && busy.start({ agent: 'revisor', task: 'Oi' }))).toBe(
      'Revisor não recebeu a tarefa: Este chat já está respondendo.',
    );
    expect(launched).toStrictEqual([]);
  });

  test('[BRIEF-BUS-U08] a task continues only a conversation this chat opened with that agent', async () => {
    const { brief, launch, launched } = world();
    const briefed = brief.execute('livre', undefined, launch);
    const calls = briefed.ok && briefed.value.brief.calls;
    const task = { agent: 'revisor', task: 'E agora?' };
    expect(await (calls && calls.start({ ...task, conversation: 'revisao' }))).toBe(
      'Tarefa passada a Revisor (conversation: revisao). Ele trabalha num chat próprio, na barra lateral, onde a pessoa acompanha. Não espere por ele: termine o seu turno contando à pessoa o que delegou.',
    );
    expect(await (calls && calls.start({ ...task, conversation: 'rascunho' }))).toBe(
      'A conversa rascunho não é uma que você abriu com Revisor: chame sem `conversation` para abrir uma nova.',
    );
    expect(await (calls && calls.start({ ...task, conversation: 'agente' }))).toBe(
      'A conversa agente não é uma que você abriu com Revisor: chame sem `conversation` para abrir uma nova.',
    );
    expect(launched).toStrictEqual([['revisao', 'E agora?']]);
  });

  test('[BRIEF-BUS-U09] an agent with a delegated task knows who called, delegates by the rooms and waits for each reply', async () => {
    const { brief, launch, replies } = world();
    const briefed = brief.execute('revisao', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.instructions).toBe(
      `Revise com cuidado.\n\n# Uma tarefa delegada\n\nVocê é Revisor, chamado por outra conversa do Verbo ADE para fazer uma tarefa do seu papel. Ela não vê esta conversa: quando terminar, responda com um resumo do que fez e do resultado, que é o que volta para quem chamou.`,
    );
    expect(turn && turn.calls?.description).toBe(
      [
        'Passa uma parte do seu trabalho a um agente e espera ele terminar: a resposta dele volta aqui para você continuar com ela. Delegue o que é do papel de outro agente (pelo que cada um faz, na lista abaixo) e junte os resultados na sua resposta.',
        CONTEXT,
        ['Agentes (agent):', '- `escritor`: Escritor', '- `tradutor`: Tradutor — Traduz.'].join(
          '\n',
        ),
      ].join('\n\n'),
    );
    const calls = turn && turn.calls;
    replies.push(
      { ok: true, value: { ok: true, text: 'Escrevi.' } },
      { ok: true, value: { ok: false, text: 'Sem cota.' } },
      { ok: true, value: { ok: true, text: '  ' } },
      { ok: false, error: { code: 'broken', message: 'O histórico não gravou.' } },
    );
    const task = { agent: 'escritor', task: 'Escreva', conversation: 'escrita' };
    expect(await (calls && calls.start(task))).toBe(
      'Escritor respondeu (conversation: escrita):\n\nEscrevi.',
    );
    expect(await (calls && calls.start(task))).toBe(
      'Escritor terminou com erro (conversation: escrita): Sem cota.',
    );
    expect(await (calls && calls.start(task))).toBe(
      'Escritor terminou sem responder nada (conversation: escrita).',
    );
    expect(await (calls && calls.start(task))).toBe(
      'Escritor não respondeu: O histórico não gravou.',
    );
  });

  test('[BRIEF-BUS-U10] an agent never delegates to one above it in the chain, nor to agents the rooms do not link it to', () => {
    const { brief, launch } = world();
    const above = brief.execute('escrita', undefined, launch);
    expect(above.ok && above.value.brief.calls).toBe(undefined);
    const free = brief.execute('rascunho', undefined, launch);
    expect(
      free.ok &&
        free.value.brief.calls?.description.endsWith('- `revisor`: Revisor — Revisa o código.'),
    ).toBe(true);
  });

  test('[BRIEF-BUS-U04] a free chat of Codex uses every MCP of its account and delegates too', () => {
    const { brief, launch } = world();
    const briefed = brief.execute('solto', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.mcp).toStrictEqual([]);
    expect(turn && turn.calls?.description.split('Agentes (agent):\n')[1]).toBe(
      '- `escritor`: Escritor\n- `revisor`: Revisor — Revisa o código.\n- `tradutor`: Tradutor — Traduz.',
    );
  });

  test('[BRIEF-BUS-U05] a chat of the person with an agent carries its prompt, only the MCPs it was given, and delegates to the others', () => {
    const { brief, launch } = world();
    const briefed = brief.execute('agente', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.mcp).toStrictEqual([GITHUB]);
    expect(turn && turn.instructions).toBe('Revise com cuidado.');
    expect(turn && turn.calls?.description.split('Agentes (agent):\n')[1]).toBe(
      '- `escritor`: Escritor\n- `tradutor`: Tradutor — Traduz.',
    );
  });

  test('[BRIEF-BUS-U06] a chat with a room carries the lead with the mission, the agents, the flow and who it calls', () => {
    const { brief, launch } = world();
    const briefed = brief.execute('sala', undefined, launch);
    expect(briefed.ok && briefed.value.brief).toStrictEqual({
      mcp: [GITHUB],
      instructions: [
        'Revise com cuidado.',
        '# A sala Entrega',
        'Você é Revisor e lidera a sala Entrega. Do código ao release.',
        '## Missão\nEntregar a versão.',
        '## Os agentes da sala\n- Escritor (`escritor`): sem descrição\n- Tradutor (`tradutor`): Traduz.',
        '## O fluxo\n- Revisor chama Escritor para fazer uma parte do trabalho.\n- Escritor manda relatos do que fez a Revisor.',
        `## Como conduzir\n${DELEGATE.join('\n\n')}\n\nTradutor não pode ser chamado daqui: faça essa parte você mesmo, seguindo o papel descrito acima.`,
      ].join('\n\n'),
      crew: [
        {
          name: 'escritor',
          description: 'Escritor, da sala Entrega.',
          prompt:
            'Escreva.\n\nVocê faz parte da sala Entrega, liderada por Revisor, que te chama para uma parte do trabalho. Responda com o que fez, como um relato.',
          model: 'claude-opus-5-5',
        },
      ],
    });
  });

  test('[BRIEF-BUS-U07] a chat that does not resolve, or whose agent is gone, comes back as the error', () => {
    const { brief, launch, transcripts, links } = world();
    expect(brief.execute('sumido', undefined, launch).ok).toBe(false);
    transcripts.save({
      id: 'orfao',
      title: '',
      runtime: CLAUDE,
      createdAt: AT,
      subject: { kind: 'agent', slug: 'sumido' },
    });
    links.link('orfao', 'claude-casa');
    expect(brief.execute('orfao', undefined, launch)).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'agents/sumido/agent.md não existe.' },
    });
  });
});
