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
import { BriefService } from './brief.service';
import { CreateService } from './create.service';
import { LineupService } from './lineup.service';
import { ResolveService } from './resolve.service';
import { RetargetService } from './retarget.service';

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

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-chats-brief-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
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
  const definitions = new DefinitionsRepository(new FsAdapter(config));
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
  const plans = new PlansRepository(new FsAdapter(config));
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
    definitions,
    plans,
    new CreateService(
      transcripts,
      links,
      new FixedMock(AT),
      new LineupService(
        definitions,
        plans,
        new BindingsRepository(new FsAdapter(secret)),
        registry,
      ),
    ),
  );
  const launched: (readonly [string, string])[] = [];
  const launch = (id: string, text: string): number => launched.push([id, text]);
  return { brief, launch, launched, transcripts, registry, links };
}

const DELEGATE = [
  'Quem conversa com a pessoa é você. Divida o trabalho como o fluxo prevê: para cada parte, chame o agente responsável com a ferramenta de agentes, pelo slug dele, passando o contexto de que ele precisa.',
  'Quando o fluxo diz que um agente chama outro, você faz a ponte: chame o segundo com o que o primeiro produziu. Os relatos voltam para você; junte-os e responda à pessoa.',
];

describe('BriefService', () => {
  test('[BRIEF-BUS-U01] a free chat of Claude Code uses every MCP of the account and can call the agents and the rooms', () => {
    const { brief, launch } = world();
    const briefed = brief.execute('livre', undefined, launch);
    const turn = briefed.ok && briefed.value.brief;
    expect(turn && turn.mcp).toStrictEqual([GITHUB, FIGMA]);
    expect(turn && turn.instructions).toBe(undefined);
    expect(turn && turn.crew).toBe(undefined);
    expect(turn && turn.calls?.description).toBe(
      [
        'Abre uma conversa com um agente ou uma sala do Verbo ADE e manda a primeira mensagem. A conversa roda sozinha, num chat próprio que a pessoa acompanha; aqui só volta o aviso de que ela abriu. Use quando a pessoa pedir para chamar um agente ou uma sala, ou quando a tarefa for de um deles. Numa sala, o líder conduz e reparte o trabalho como o fluxo dela prevê.',
        [
          'Com quem (kind e slug):',
          '- agente `escritor`: Escritor',
          '- agente `revisor`: Revisor — Revisa o código.',
          '- agente `tradutor`: Tradutor — Traduz.',
          '- sala `entrega`: Entrega — Do código ao release.',
        ].join('\n'),
      ].join('\n\n'),
    );
  });

  test('[BRIEF-BUS-U02] a call opens a conversation with the agent or room and launches it with the message', async () => {
    const { brief, launch, launched, transcripts } = world();
    const briefed = brief.execute('livre', undefined, launch);
    const calls = briefed.ok && briefed.value.brief.calls;
    expect(
      await (calls && calls.start({ kind: 'room', slug: 'entrega', message: 'Solte a 1.2' })),
    ).toBe(
      'Conversa com Entrega aberta (2026-11-27-t1): ela roda sozinha e aparece nos chats, onde a pessoa acompanha e responde.',
    );
    expect(launched).toStrictEqual([['2026-11-27-t1', 'Solte a 1.2']]);
    expect(transcripts.read('2026-11-27-t1')).toStrictEqual({
      ok: true,
      value: {
        id: '2026-11-27-t1',
        title: '',
        runtime: CLAUDE,
        createdAt: AT,
        subject: { kind: 'room', slug: 'entrega' },
      },
    });
  });

  test('[BRIEF-BUS-U03] a call to someone unknown, or that cannot run, opens nothing and says why', async () => {
    const { brief, launch, launched, registry } = world();
    registry.remove('codex-casa');
    const briefed = brief.execute('livre', undefined, launch);
    const calls = briefed.ok && briefed.value.brief.calls;
    expect(await (calls && calls.start({ kind: 'agent', slug: 'sumido', message: 'Oi' }))).toBe(
      'Nenhum agent sumido: veja com quem na descrição.',
    );
    expect(await (calls && calls.start({ kind: 'agent', slug: 'tradutor', message: 'Oi' }))).toBe(
      'A conversa não abriu: Nenhuma conta do codex para conversar com Tradutor: conecte uma nas configurações.',
    );
    expect(launched).toStrictEqual([]);
  });

  test('[BRIEF-BUS-U04] a free chat of Codex uses every MCP and calls no one', () => {
    const { brief, launch } = world();
    const briefed = brief.execute('solto', undefined, launch);
    expect(briefed.ok && briefed.value.brief).toStrictEqual({ mcp: [] });
  });

  test('[BRIEF-BUS-U05] a chat with an agent carries its prompt and only the MCPs it was given', () => {
    const { brief, launch } = world();
    const briefed = brief.execute('agente', undefined, launch);
    expect(briefed.ok && briefed.value.brief).toStrictEqual({
      mcp: [GITHUB],
      instructions: 'Revise com cuidado.',
    });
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
