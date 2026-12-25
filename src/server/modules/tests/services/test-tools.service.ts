import { z } from 'zod';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { Suite, SuiteResult, TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { Followed, FollowService } from './follow.service';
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
  paths: z
    .array(z.string())
    .optional()
    .describe(
      'Os caminhos (arquivos, pastas ou globs, relativos à raiz da cópia testada) sobre os quais as baterias rodam; sem eles, o repositório inteiro.',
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
  const paths = run.paths === undefined ? [] : [`Caminhos: ${run.paths.join(', ')}`];
  return [
    `Execução ${run.id}: ${run.status}`,
    `Código: ${run.branch ?? 'HEAD solto'} (foto ${run.commit.slice(0, 10)}), em ${run.source}`,
    ...paths,
    ...full,
  ];
}

/**
 * Numa execução com caminhos, as baterias que não rodaram sobre eles: as que ficaram de fora do
 * pedido (sem `paths` na receita) e as puladas porque a receita mudou antes da vez delas (a bateria
 * saiu, ou perdeu o `paths`). Uma bateria pulada assim faz a execução falhar: as puladas só são
 * explicadas na que falhou (numa cancelada, ou ainda rodando com um cancelamento a caminho, elas são
 * do cancelamento).
 */
function scopedOf(run: TestRun): string[] {
  if (run.paths === undefined) return [];
  const pathless =
    run.pathless === undefined
      ? []
      : [`Não rodaram (não aceitam caminhos; sem paths na receita): ${run.pathless.join(', ')}`];
  const skipped = run.results
    .filter((result) => result.status === 'skipped')
    .map((result) => result.suite);
  return skipped.length === 0 || run.status !== 'failed'
    ? pathless
    : [
        ...pathless,
        `Puladas (a receita mudou: a bateria saiu ou não aceita mais caminhos): ${skipped.join(', ')}`,
      ];
}

/** Uma bateria na lista da descrição: o id, o nome e se aceita caminhos. */
function suiteOf(suite: Suite): string {
  const name = suite.name === undefined ? '' : ` (${suite.name})`;
  return `${suite.id}${name}${suite.paths === undefined ? '' : ' [aceita caminhos]'}`;
}

/** O que a descrição da `run_tests` diz dos caminhos: quais baterias os aceitam e como pedir. */
function pathsOf(suites: readonly Suite[]): string {
  return suites.some((suite) => suite.paths !== undefined)
    ? 'Com paths (arquivos, pastas ou globs com *, ? e **, relativos à raiz da cópia testada; chaves como {a,b} não são expandidas: passe um caminho por alternativa), só rodam as baterias que aceitam caminhos (as marcadas com [aceita caminhos]), e só sobre eles: sem suites, rodam todas essas (o relatório lista as que não rodaram), e pedir em suites uma que não aceita é recusado. Passe specs ou pastas de specs: um caminho que não casa com nada faz a bateria falhar.'
    : 'Nenhuma bateria deste projeto aceita caminhos: um pedido com paths é recusado.';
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
function report({ run, log, machine }: Followed): string {
  const head = headOf(run, log);
  if (run.status === 'queued') head.push(queuedLine(run, machine ?? null));
  if (run.slot !== null) head.push(`Vaga: ${String(run.slot)}`);
  if (run.error !== null) head.push(`Erro: ${run.error}`);
  const suites = run.results.map(lineOf);
  const waiting = run.suites.filter(
    (suite) => !run.results.some((result) => result.suite === suite),
  );
  return [
    ...head,
    ...cachedOf(run),
    ...scopedOf(run),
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
  ) {}

  async execute(chat: Chat): Promise<AppTool[]> {
    // A tarefa com uma cópia de trabalho testa o código dela, não o da raiz do projeto.
    const source = chat.worktree?.path ?? chat.project;
    if (source === undefined) return [];
    const project = await this.git.main(source);
    if (!project.ok) return [];
    const board = this.board.execute(project.value);
    if (!board.ok || board.value.suites.length === 0) return [];
    const suites = board.value.suites.map(suiteOf).join(', ');
    const agent = chat.subject?.kind === 'agent' ? chat.subject.slug : undefined;
    return [
      {
        name: 'run_tests',
        description: `Põe na fila de testes do projeto o código desta pasta (ou de outra worktree do projeto, em path) como está agora, inclusive o que ainda não foi commitado, e espera o resultado. Cada execução roda numa cópia isolada, com portas e containers só dela: nada que outro agente rode atrapalha, e nada aqui o atrapalha. Até ${String(board.value.parallel)} execução(ões) roda(m) ao mesmo tempo; as outras esperam a vez na fila, e a espera conta. Baterias: ${suites}. ${pathsOf(board.value.suites)} Uma bateria que já passou com este mesmo código (o mesmo conteúdo, commitado ou não), a mesma base e a mesma receita não roda de novo: o resultado vem do cache, marcado como reaproveitado (com fresh: true, roda tudo). O cache separa as execuções limitadas a caminhos das completas: uma só reaproveita outra do mesmo tipo, e com os mesmos caminhos. Devolve o resultado de cada bateria (com o fim da saída das que falharam) e o caminho do log completo. Com wait: false, só põe na fila e devolve o id, para acompanhar com test_run ou desistir com cancel_tests.`,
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
            paths: wanted.paths,
          });
          if (!queued.ok) return queued.error.message;
          return await this.followed(queued.value.id, wanted.wait !== false);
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
          return done.ok ? report(done.value) : done.error.message;
        },
      },
    ];
  }

  /** O que contar de uma execução olhada (ou esperada). */
  private async followed(id: string, wait: boolean): Promise<string> {
    const done = await this.follow.execute(id, { wait });
    return done.ok ? report(done.value) : done.error.message;
  }
}
