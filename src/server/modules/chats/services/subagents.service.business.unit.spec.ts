import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import type { AppTool, Chat, Launch, Reply } from '../../../../shared/schemas/chat.schema';
import type { Tokens } from '../../../../shared/schemas/metrics.schema';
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
import { TurnsRepository } from '../repositories/turns.repository';
import { CreateService } from './create.service';
import { LineupService } from './lineup.service';
import { SeatService } from './seat.service';
import { RecruitService } from './recruit.service';
import { AidesService } from './aides.service';
import { SubagentsService } from './subagents.service';
import { ScriptedMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';
import { OfferService } from './offer.service';
import { StopService } from './stop.service';
import { FollowService } from './follow.service';

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-subagents-'));
  roots.push(dir);
  return dir;
}

const AT = '2026-12-01T22:00:00.000Z';

const CLAUDE: Runtime = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'bypassPermissions',
  allowedTools: ['Bash'],
  disallowedTools: [],
};

/** A conversa da pessoa que chama os subagentes, num projeto. */
const CALLER: Chat = {
  id: 'pessoa',
  title: 'Indicação',
  runtime: CLAUDE,
  createdAt: AT,
  project: '/repos/loja',
};

/** Uma resposta que deu certo. */
function replied(text: string): Reply {
  return { ok: true, text, interrupted: false };
}

/** As contas desta máquina (duas do Claude Code e uma do Codex) e o serviço montado como no servidor. */
function world(connections = true) {
  const config = root();
  const secret = root();
  const registry = new RegistryRepository(new FsAdapter(secret));
  const accounts = [
    { id: 'claude-pessoal', provider: 'claude-code', label: 'Pessoal', auth: 'subscription' },
    { id: 'claude-trabalho', provider: 'claude-code', label: 'Trabalho', auth: 'subscription' },
    { id: 'codex-pessoal', provider: 'codex', label: 'Codex', auth: 'api-key' },
  ] as const;
  accounts.filter(() => connections).forEach((account) => registry.add(account));
  const links = new LinksRepository(new FsAdapter(secret));
  links.link('pessoa', 'claude-trabalho');
  const transcripts = new TranscriptsRepository(new FsAdapter(config));
  transcripts.save(CALLER);
  const mine = new MineService(
    new PersonService(new GitMock([])),
    new PeopleRepository(new FsAdapter('/')),
  );
  const plans = new PlansRepository(new FsAdapter(config), new FsAdapter('/'));
  const definitions = new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/'));
  const lineup = new LineupService(
    plans,
    registry,
    new CastService(definitions, mine),
    new SeatService(new BindingsRepository(new FsAdapter(secret)), registry, mine),
  );
  const create = new CreateService(transcripts, links, new FixedMock(AT), lineup);
  const records = new RecordsRepository(new FsAdapter(root()));
  const turns = new TurnsRepository();
  const aided: { caller: string; tokens: Tokens }[] = [];
  const service = new SubagentsService(
    new OfferService(
      registry,
      new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
    ),
    new RecruitService(
      links,
      create,
      new OwnService(records),
      new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
    ),
    transcripts,
    new FollowService(turns, new StopService(turns)),
  );
  const aides = new AidesService({ execute: () => ok(null) }, service, undefined, {
    aid: (caller, tokens) => aided.push({ caller, tokens }),
  });
  return { service, aides, transcripts, links, turns, records, aided };
}

/** Um `launch` que anota o que cada subagente recebeu e responde com o que fez. */
function recording() {
  const sent: { id: string; text: string }[] = [];
  const launch: Launch = (id, text) => {
    sent.push({ id, text });
    return Promise.resolve(ok(Promise.resolve(ok(replied(`feito: ${text}`)))));
  };
  return { sent, launch };
}

/** A ferramenta que o serviço dá à conversa. */
function toolOf(w: ReturnType<typeof world>, launch: Launch, chat: Chat = CALLER): AppTool | null {
  const given = w.service.execute(chat, launch);
  return (given.ok && given.value) || null;
}

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

/** Um subagente cujo turno não começa. */
const busy: Launch = () =>
  Promise.resolve({ ok: false, error: { code: 'busy', message: 'Ocupado.' } });
/** Um subagente que termina com erro. */
const failing: Launch = () =>
  Promise.resolve(ok(Promise.resolve(ok({ ok: false, text: 'Sem cota.', interrupted: false }))));
/** Um subagente cujo turno quebra. */
const broken: Launch = () =>
  Promise.resolve(
    ok(Promise.resolve({ ok: false, error: { code: 'io', message: 'Disco cheio.' } })),
  );
/** Um subagente que não diz nada. */
const silent: Launch = () => Promise.resolve(ok(Promise.resolve(ok(replied('  ')))));

describe('SubagentsService', () => {
  test('[SUBAG-BUS-U01] the conversation takes run_subagents, listing the connected providers with their accounts and models', () => {
    const w = world();
    const tool = toolOf(w, recording().launch);
    const lines = tool?.description.split('\n') ?? [];
    expect(tool?.name).toBe('run_subagents');
    expect(lines.filter((line) => line.startsWith('- `'))).toStrictEqual([
      '- `claude-code` (Claude Code): contas `claude-pessoal` (Pessoal), `claude-trabalho` (Trabalho); modelos `claude-fable-5-2` (Fable 5.2), `claude-opus-5-5` (Opus 5.5), `claude-sonnet-5-5` (Sonnet 5.5), `claude-haiku-5-5` (Haiku 5.5).',
      '- `codex` (Codex): contas `codex-pessoal` (Codex); modelos `gpt-6.2-sol` (GPT-6.2 Sol), `gpt-6.2-astra` (GPT-6.2 Astra), `gpt-6.1-terra` (GPT-6.1 Terra), `gpt-6-luna` (GPT-6 Luna).',
    ]);
    expect(lines.at(-1)).toBe(
      'Esta conversa roda no `claude-code`, com `claude-opus-5-5`: sem `provider`, o subagente usa o mesmo provedor, modelo, esforço e conta.',
    );
  });

  test('[SUBAG-BUS-U02] a subagent gets no tool, and neither does a machine without connected accounts', () => {
    const helper = { ...CALLER, id: 'ajudante', subagent: { caller: 'pessoa', label: 'testes' } };
    expect(world().service.execute(helper, recording().launch)).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(world(false).service.execute(CALLER, recording().launch)).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('[SUBAG-BUS-U03] without a provider, the subagent runs like the caller (same provider, model, effort, permissions and account), in its project, and its answer comes back', async () => {
    const w = world();
    const { sent, launch } = recording();
    const answer = await toolOf(w, launch)?.start({
      subagents: [{ label: 'testes da API', task: 'Escreva os testes da rota de leads.' }],
    });
    expect(answer).toBe(
      '## testes da API (conversation: 2026-12-01-t1; claude-code, claude-opus-5-5)\nfeito: Escreva os testes da rota de leads.',
    );
    expect(sent).toStrictEqual([
      { id: '2026-12-01-t1', text: 'Escreva os testes da rota de leads.' },
    ]);
    expect(w.transcripts.read('2026-12-01-t1')).toStrictEqual({
      ok: true,
      value: {
        id: '2026-12-01-t1',
        title: '',
        runtime: CLAUDE,
        createdAt: AT,
        subagent: { caller: 'pessoa', label: 'testes da API' },
        project: '/repos/loja',
      },
    });
    expect(w.links.find('2026-12-01-t1')).toStrictEqual({ ok: true, value: 'claude-trabalho' });
  });

  test('[SUBAG-BUS-U04] on another provider, it takes that provider’s default model, medium effort, its first account and the equivalent permissions', async () => {
    const w = world();
    const { launch } = recording();
    await toolOf(w, launch)?.start({
      subagents: [{ label: 'segunda opinião', task: 'Revise o diff.', provider: 'codex' }],
    });
    expect(w.transcripts.read('2026-12-01-t1')).toStrictEqual({
      ok: true,
      value: {
        id: '2026-12-01-t1',
        title: '',
        runtime: {
          provider: 'codex',
          model: 'gpt-6.2-sol',
          reasoningEffort: 'medium',
          approvalPolicy: 'never',
          sandbox: 'danger-full-access',
        },
        createdAt: AT,
        subagent: { caller: 'pessoa', label: 'segunda opinião' },
        project: '/repos/loja',
      },
    });
    expect(w.links.find('2026-12-01-t1')).toStrictEqual({ ok: true, value: 'codex-pessoal' });
  });

  test('[SUBAG-BUS-U05] the chosen model, effort and account are the ones it runs with', async () => {
    const w = world();
    await toolOf(w, recording().launch)?.start({
      subagents: [
        {
          label: 'busca rápida',
          task: 'Ache onde o lead é criado.',
          model: 'claude-haiku-5-5',
          effort: 'low',
          account: 'claude-pessoal',
        },
      ],
    });
    const chat = w.transcripts.read('2026-12-01-t1');
    expect(chat.ok && chat.value.runtime).toStrictEqual({
      ...CLAUDE,
      model: 'claude-haiku-5-5',
      effort: 'low',
    });
    expect(w.links.find('2026-12-01-t1')).toStrictEqual({ ok: true, value: 'claude-pessoal' });
  });

  test('[SUBAG-BUS-U06] a model the provider does not offer, an account of another provider or a bad input start nothing', async () => {
    const w = world();
    const { sent, launch } = recording();
    const tool = toolOf(w, launch);
    const answer = await tool?.start({
      subagents: [
        { label: 'modelo errado', task: 'x', provider: 'codex', model: 'claude-opus-5-5' },
        { label: 'conta errada', task: 'x', account: 'codex-pessoal' },
      ],
    });
    expect(answer).toBe(
      [
        '## modelo errado\nNão começou: O Codex não oferece o modelo claude-opus-5-5: use um dos da descrição.',
        '## conta errada\nNão começou: A conta codex-pessoal não é do Claude Code: use uma da descrição.',
      ].join('\n\n'),
    );
    expect(await tool?.start({ subagents: [] })).toBe(
      'Entrada recusada: ✖ Too small: expected array to have >=1 items\n  → at subagents',
    );
    expect(sent).toStrictEqual([]);
  });

  test('[SUBAG-BUS-U07] a provider without a connected account is refused', async () => {
    const w = world();
    const secret = root();
    const registry = new RegistryRepository(new FsAdapter(secret));
    registry.add({ id: 'claude-so', provider: 'claude-code', label: 'Só', auth: 'subscription' });
    const service = new SubagentsService(
      new OfferService(
        registry,
        new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
      ),
      new RecruitService(
        w.links,
        new CreateService(
          w.transcripts,
          w.links,
          new FixedMock(AT),
          new LineupService(
            new PlansRepository(new FsAdapter(root()), new FsAdapter('/')),
            registry,
            new CastService(
              new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/')),
              new MineService(
                new PersonService(new GitMock([])),
                new PeopleRepository(new FsAdapter('/')),
              ),
            ),
            new SeatService(
              new BindingsRepository(new FsAdapter(secret)),
              registry,
              new MineService(
                new PersonService(new GitMock([])),
                new PeopleRepository(new FsAdapter('/')),
              ),
            ),
          ),
        ),
        new OwnService(w.records),
        new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
      ),
      w.transcripts,
      new FollowService(w.turns, new StopService(w.turns)),
    );
    const given = service.execute(CALLER, recording().launch);
    const tool = (given.ok && given.value) || null;
    expect(
      await tool?.start({ subagents: [{ label: 'no codex', task: 'x', provider: 'codex' }] }),
    ).toBe(
      '## no codex\nNão começou: Nenhuma conta do Codex está conectada: use um provedor da descrição.',
    );
  });

  test('[SUBAG-BUS-U08] a subagent it called takes one more message in the same conversation; someone else’s does not', async () => {
    const w = world();
    const { sent, launch } = recording();
    const tool = toolOf(w, launch);
    await tool?.start({ subagents: [{ label: 'testes', task: 'Escreva os testes.' }] });
    w.transcripts.save({ ...CALLER, id: 'alheio', subagent: { caller: 'outra', label: 'x' } });
    const answer = await tool?.start({
      subagents: [
        { label: 'testes', task: 'Agora os de erro.', conversation: '2026-12-01-t1' },
        { label: 'alheio', task: 'Oi.', conversation: 'alheio' },
      ],
    });
    expect(answer).toBe(
      [
        '## testes (conversation: 2026-12-01-t1; claude-code, claude-opus-5-5)\nfeito: Agora os de erro.',
        '## alheio\nNão começou: alheio não é um subagente que esta conversa chamou: chame sem `conversation` para um novo.',
      ].join('\n\n'),
    );
    expect(sent.map(({ id }) => id)).toStrictEqual(['2026-12-01-t1', '2026-12-01-t1']);
  });

  test('[SUBAG-BUS-U09] parts run at the same time, and stopping the caller stops every subagent', async () => {
    const w = world();
    w.turns.start('pessoa');
    const launch: Launch = (id) => {
      w.turns.start(id);
      const stopped = new Promise<Reply>((resolve) => {
        w.turns.bind(id, () => resolve({ ok: false, text: '', interrupted: true }));
      });
      return Promise.resolve(ok(stopped.then((reply) => ok(reply))));
    };
    const answering = toolOf(w, launch)?.start({
      subagents: [
        { label: 'parte um', task: 'Um.' },
        { label: 'parte dois', task: 'Dois.' },
      ],
    });
    await settle();
    expect(w.turns.activity().working).toStrictEqual(['pessoa', '2026-12-01-t1', '2026-12-01-t2']);
    new StopService(w.turns).execute('pessoa');
    expect(await answering).toBe(
      [
        '## parte um (conversation: 2026-12-01-t1; claude-code, claude-opus-5-5)\nFoi interrompido.',
        '## parte dois (conversation: 2026-12-01-t2; claude-code, claude-opus-5-5)\nFoi interrompido.',
      ].join('\n\n'),
    );
  });

  test('[SUBAG-BUS-U10] a subagent works in the worktree the caller created to iterate', async () => {
    const w = world();
    w.records.put({
      id: 'indicacao-t1',
      project: '/repos/loja',
      name: 'Indicação',
      path: '/copias/indicacao-t1',
      from: 'main',
      branch: 'verbo/indicacao',
      ports: {},
      open: null,
      prepared: false,
      created: AT,
      kind: 'task',
      chat: 'pessoa',
    });
    await toolOf(w, recording().launch)?.start({
      subagents: [{ label: 'estilo', task: 'Ajuste o CSS.' }],
    });
    const chat = w.transcripts.read('2026-12-01-t1');
    expect(chat.ok && chat.value.worktree).toStrictEqual({
      path: '/copias/indicacao-t1',
      branch: 'verbo/indicacao',
      from: 'main',
    });
  });

  test('[SUBAG-BUS-U11] a subagent whose turn cannot start, or that fails, says so', async () => {
    const w = world();
    expect(await toolOf(w, busy)?.start({ subagents: [{ label: 'ocupado', task: 'x' }] })).toBe(
      '## ocupado\nNão começou: Ocupado.',
    );
    expect(await toolOf(w, failing)?.start({ subagents: [{ label: 'sem cota', task: 'x' }] })).toBe(
      '## sem cota (conversation: 2026-12-01-t2; claude-code, claude-opus-5-5)\nTerminou com erro: Sem cota.',
    );
    expect(await toolOf(w, broken)?.start({ subagents: [{ label: 'disco', task: 'x' }] })).toBe(
      '## disco (conversation: 2026-12-01-t3; claude-code, claude-opus-5-5)\nNão respondeu: Disco cheio.',
    );
    expect(await toolOf(w, silent)?.start({ subagents: [{ label: 'mudo', task: 'x' }] })).toBe(
      '## mudo (conversation: 2026-12-01-t4; claude-code, claude-opus-5-5)\nTerminou sem responder nada.',
    );
  });

  test('[SUBAG-BUS-U12] through the aides, the tokens of each subagent turn go to the call of the conversation that asked; a turn without them adds nothing', async () => {
    const w = world();
    const tokens: Tokens = { input: { total: 20, cacheRead: 4, cacheWrite: 1 }, output: 2 };
    const measured: Launch = () =>
      Promise.resolve(ok(Promise.resolve(ok({ ...replied('feito'), tokens }))));
    const toolsOf = (launch: Launch) => {
      const tools = w.aides.execute(CALLER, launch);
      return tools.ok ? tools.value.find((tool) => tool.name === 'run_subagents') : undefined;
    };
    await toolsOf(measured)?.start({
      subagents: [
        { label: 'primeira', task: 'x' },
        { label: 'segunda', task: 'y' },
      ],
    });
    await toolsOf(silent)?.start({ subagents: [{ label: 'mudo', task: 'z' }] });
    expect(w.aided).toStrictEqual([
      { caller: CALLER.id, tokens },
      { caller: CALLER.id, tokens },
    ]);
  });
});
