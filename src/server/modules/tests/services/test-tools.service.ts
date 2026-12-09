import { z } from 'zod';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { SuiteResult, TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { LimitsPort } from '../../machine/public.port';
import type { FollowService } from './follow.service';
import type { ListService } from './list.service';
import type { RequestService } from './request.service';

/** A entrada da `run_tests`. */
const runInput = z.object({
  path: z
    .string()
    .min(1)
    .optional()
    .describe(
      'A pasta (o caminho absoluto de uma worktree do mesmo projeto) cujo código testar; sem ela, a pasta desta conversa.',
    ),
  suites: z
    .array(z.string().min(1))
    .optional()
    .describe('Os ids das baterias a rodar; sem nenhum, todas.'),
  wait: z
    .boolean()
    .optional()
    .describe('Esperar o resultado (o padrão); com false, só põe na fila e devolve o id.'),
  fresh: z
    .boolean()
    .optional()
    .describe(
      'Rodar de novo mesmo as baterias que já passaram neste mesmo código (para ver se uma é instável). O padrão reaproveita o que já passou.',
    ),
});

/** A entrada da `test_run`. */
const lookInput = z.object({
  id: z.string().min(1).describe('O id da execução, como a run_tests devolveu.'),
  wait: z.boolean().optional().describe('Esperar ela terminar (o padrão é só olhar como está).'),
});

/** A entrada da `cancel_tests`. */
const cancelInput = z.object({
  id: z.string().min(1).describe('O id da execução que esta conversa pediu.'),
});

/** O tanto do fim da saída de uma bateria que falhou que volta ao modelo. */
const TAIL = 3000;

/** O começo do relatório: o estado, o código testado e onde está o log completo. */
function headOf(run: TestRun, log: string | null): string[] {
  const full =
    log === null ? [] : [`Log completo: ${log} (abaixo vai só o fim de cada bateria que falhou).`];
  return [
    `Execução ${run.id}: ${run.status}`,
    `Código: ${run.branch ?? 'HEAD solto'} (foto ${run.commit.slice(0, 10)}), em ${run.source}`,
    ...full,
  ];
}

/** Uma bateria no relatório: como terminou, em quanto tempo, de onde veio e o fim da saída se falhou. */
function lineOf(result: SuiteResult): string {
  const code = result.code === null ? '' : `, código ${String(result.code)}`;
  const from = result.reused === undefined ? '' : `, reaproveitada da execução ${result.reused}`;
  const line = `- ${result.suite}: ${result.status} (${String(result.seconds)}s${code}${from})`;
  const failed = result.status === 'failed' || result.status === 'timeout';
  // Uma bateria que falhou sem dizer nada não ganha um bloco vazio.
  const said = result.tail.trim();
  return failed && said !== '' ? `${line}\n\`\`\`\n${said.slice(-TAIL)}\n\`\`\`` : line;
}

/** Quantas baterias vieram do cache, quando alguma veio. */
function cachedOf(run: TestRun): string[] {
  const reused = run.results.filter((result) => result.reused !== undefined).length;
  return reused === 0
    ? []
    : [
        `${String(reused)} bateria(s) não rodaram: já tinham passado com este mesmo código, base e receita (o resultado veio do cache; fresh: true roda de novo).`,
      ];
}

/**
 * A linha da fila: quantas estão na frente e, quando o projeto tem vaga e só a máquina barra, o
 * limite de testes dela.
 */
function queuedLine(run: TestRun, machine: number | null): string {
  const line = `Na fila: ${String(run.ahead)} na frente.`;
  if (run.waitsFor !== 'machine' || machine === null) return line;
  return `${line} O projeto tem vaga; espera o limite de testes da máquina (${String(machine)} ao mesmo tempo, em todos os projetos).`;
}

/**
 * O que contar ao modelo de uma execução: o estado, a fila (com o limite de testes da máquina,
 * quando é ele que barra), cada bateria (com o fim das que falharam, e de onde veio a que veio do
 * cache) e onde está o log completo.
 */
function report(run: TestRun, machine: number | null, log: string | null = null): string {
  const head = headOf(run, log);
  if (run.status === 'queued') head.push(queuedLine(run, machine));
  if (run.slot !== null) head.push(`Vaga: ${String(run.slot)}`);
  if (run.error !== null) head.push(`Erro: ${run.error}`);
  const suites = run.results.map(lineOf);
  const waiting = run.suites.filter(
    (suite) => !run.results.some((result) => result.suite === suite),
  );
  return [
    ...head,
    ...cachedOf(run),
    ...(suites.length > 0 ? ['Baterias:', ...suites] : []),
    ...(waiting.length > 0 && run.status !== 'cancelled' && run.status !== 'error'
      ? [`Ainda vão rodar: ${waiting.join(', ')}`]
      : []),
  ].join('\n');
}

/**
 * As ferramentas de testes de um chat num projeto com `tests` na receita: `run_tests` pede os testes
 * do código em que o chat trabalha (a pasta dele, como está agora) e espera o resultado; `test_run`
 * olha (ou espera) uma execução; `cancel_tests` cancela uma que este chat pediu. Fora de um projeto
 * com testes, nenhuma.
 */
export class TestToolsService {
  constructor(
    private readonly request: RequestService,
    private readonly follow: FollowService,
    private readonly board: ListService,
    private readonly git: GitProvider,
    /** Os limites da máquina (sem eles, nenhum: só os dos projetos). */
    private readonly limits?: LimitsPort,
  ) {}

  async execute(chat: Chat): Promise<AppTool[]> {
    // A tarefa com uma cópia de trabalho testa o código dela, não o da raiz do projeto.
    const source = chat.worktree?.path ?? chat.project;
    if (source === undefined) return [];
    const project = await this.git.main(source);
    if (!project.ok) return [];
    const board = this.board.execute(project.value);
    if (!board.ok || board.value.suites.length === 0) return [];
    const suites = board.value.suites
      .map((suite) => `${suite.id}${suite.name === undefined ? '' : ` (${suite.name})`}`)
      .join(', ');
    const agent = chat.subject?.kind === 'agent' ? chat.subject.slug : undefined;
    return [
      {
        name: 'run_tests',
        description: `Põe na fila de testes do projeto o código desta pasta (ou de outra worktree do projeto, em path) como está agora, inclusive o que ainda não foi commitado, e espera o resultado. Cada execução roda numa cópia isolada, com portas e containers só dela: nada que outro agente rode atrapalha, e nada aqui o atrapalha. Até ${String(board.value.parallel)} execução(ões) roda(m) ao mesmo tempo; as outras esperam a vez na fila, e a espera conta. Baterias: ${suites}. Uma bateria que já passou com este mesmo código (o mesmo conteúdo, commitado ou não), a mesma base e a mesma receita não roda de novo: o resultado vem do cache, marcado como reaproveitado (com fresh: true, roda tudo). Devolve o resultado de cada bateria (com o fim da saída das que falharam) e o caminho do log completo. Com wait: false, só põe na fila e devolve o id, para acompanhar com test_run ou desistir com cancel_tests.`,
        input: runInput,
        start: async (input) => {
          const parsed = runInput.safeParse(input);
          const wanted = parsed.success ? parsed.data : {};
          const target = wanted.path ?? source;
          const owner = await this.git.main(target);
          if (!owner.ok || owner.value !== project.value)
            return `${target} não é uma pasta do projeto ${project.value}.`;
          const queued = await this.request.execute({
            source: target,
            suites: wanted.suites ?? [],
            requester: chat.id,
            agent,
            fresh: wanted.fresh,
          });
          if (!queued.ok) return queued.error.message;
          if (wanted.wait === false)
            return report(queued.value, this.limits?.limit('tests') ?? null);
          return await this.followed(queued.value.id, true);
        },
      },
      {
        name: 'test_run',
        description:
          'Como está uma execução de testes (pelo id que a run_tests devolveu): na fila (e quantas na frente), rodando, ou o resultado, com o caminho do log completo. Com wait: true, espera ela terminar e devolve o resultado.',
        input: lookInput,
        start: async (input) => {
          const parsed = lookInput.safeParse(input);
          if (!parsed.success) return 'Diga o id da execução.';
          return await this.followed(parsed.data.id, parsed.data.wait ?? false);
        },
      },
      {
        name: 'cancel_tests',
        description:
          'Cancela uma execução de testes que esta conversa pediu (pelo id): na fila, ela sai na hora; rodando, a bateria da vez é parada e as que faltam ficam puladas. Use quando o resultado não interessa mais (o código já mudou, ou a bateria errada foi pedida), para liberar a fila.',
        input: cancelInput,
        start: async (input) => {
          const parsed = cancelInput.safeParse(input);
          if (!parsed.success) return 'Diga o id da execução.';
          const done = await this.follow.execute(parsed.data.id, { cancelBy: chat.id });
          return done.ok
            ? report(done.value.run, this.limits?.limit('tests') ?? null, done.value.log)
            : done.error.message;
        },
      },
    ];
  }

  /** O que contar de uma execução olhada (ou esperada). */
  private async followed(id: string, wait: boolean): Promise<string> {
    const done = await this.follow.execute(id, { wait });
    return done.ok
      ? report(done.value.run, this.limits?.limit('tests') ?? null, done.value.log)
      : done.error.message;
  }
}
