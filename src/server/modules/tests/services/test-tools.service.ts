import { z } from 'zod';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { ListService } from './list.service';
import type { RequestService } from './request.service';
import type { WaitService } from './wait.service';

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
});

/** A entrada da `test_run`. */
const lookInput = z.object({
  id: z.string().min(1).describe('O id da execução, como a run_tests devolveu.'),
  wait: z.boolean().optional().describe('Esperar ela terminar (o padrão é só olhar como está).'),
});

/** O tanto do fim da saída de uma bateria que falhou que volta ao modelo. */
const TAIL = 3000;

/** O que contar ao modelo de uma execução: o estado, a fila e cada bateria (com o fim das que falharam). */
function report(run: TestRun): string {
  const head = [
    `Execução ${run.id}: ${run.status}`,
    `Código: ${run.branch ?? 'HEAD solto'} (foto ${run.commit.slice(0, 10)}), em ${run.source}`,
  ];
  if (run.status === 'queued') head.push(`Na fila: ${String(run.ahead)} na frente.`);
  if (run.slot !== null) head.push(`Vaga: ${String(run.slot)}`);
  if (run.error !== null) head.push(`Erro: ${run.error}`);
  const suites = run.results.map((result) => {
    const line = `- ${result.suite}: ${result.status} (${String(result.seconds)}s${result.code === null ? '' : `, código ${String(result.code)}`})`;
    const failed = result.status === 'failed' || result.status === 'timeout';
    // Uma bateria que falhou sem dizer nada não ganha um bloco vazio.
    const said = result.tail.trim();
    return failed && said !== '' ? `${line}\n\`\`\`\n${said.slice(-TAIL)}\n\`\`\`` : line;
  });
  const waiting = run.suites.filter(
    (suite) => !run.results.some((result) => result.suite === suite),
  );
  return [
    ...head,
    ...(suites.length > 0 ? ['Baterias:', ...suites] : []),
    ...(waiting.length > 0 && run.status !== 'cancelled' && run.status !== 'error'
      ? [`Ainda vão rodar: ${waiting.join(', ')}`]
      : []),
  ].join('\n');
}

/**
 * As ferramentas de testes de um chat num projeto com `tests` na receita: `run_tests` pede os testes
 * do código em que o chat trabalha (a pasta dele, como está agora) e espera o resultado; `test_run`
 * olha (ou espera) uma execução. Fora de um projeto com testes, nenhuma.
 */
export class TestToolsService {
  constructor(
    private readonly request: RequestService,
    private readonly wait: WaitService,
    private readonly board: ListService,
    private readonly git: GitProvider,
  ) {}

  execute(chat: Chat): AppTool[] {
    // A tarefa com uma cópia de trabalho testa o código dela, não o da raiz do projeto.
    const source = chat.worktree?.path ?? chat.project;
    if (source === undefined) return [];
    const project = this.git.main(source);
    if (!project.ok) return [];
    const board = this.board.execute(project.value);
    if (!board.ok || board.value.suites.length === 0) return [];
    const suites = board.value.suites
      .map((suite) => `${suite.id}${suite.name === undefined ? '' : ` (${suite.name})`}`)
      .join(', ');
    return [
      {
        name: 'run_tests',
        description: `Põe na fila de testes do projeto o código desta pasta (ou de outra worktree do projeto, em path) como está agora, inclusive o que ainda não foi commitado, e espera o resultado. Cada execução roda numa cópia isolada, com portas e containers só dela: nada que outro agente rode atrapalha, e nada aqui o atrapalha. Até ${String(board.value.parallel)} execução(ões) roda(m) ao mesmo tempo; as outras esperam a vez na fila, e a espera conta. Baterias: ${suites}. Devolve o resultado de cada bateria (com o fim da saída das que falharam). Com wait: false, só põe na fila e devolve o id, para acompanhar com test_run.`,
        input: runInput,
        start: async (input) => {
          const parsed = runInput.safeParse(input);
          const wanted = parsed.success ? parsed.data : {};
          const target = wanted.path ?? source;
          const owner = this.git.main(target);
          if (!owner.ok || owner.value !== project.value)
            return `${target} não é uma pasta do projeto ${project.value}.`;
          const queued = this.request.execute({
            source: target,
            suites: wanted.suites ?? [],
            requester: chat.id,
          });
          if (!queued.ok) return queued.error.message;
          if (wanted.wait === false) return report(queued.value);
          const done = await this.wait.execute(queued.value.id, true);
          return done.ok ? report(done.value) : done.error.message;
        },
      },
      {
        name: 'test_run',
        description:
          'Como está uma execução de testes (pelo id que a run_tests devolveu): na fila (e quantas na frente), rodando, ou o resultado. Com wait: true, espera ela terminar e devolve o resultado.',
        input: lookInput,
        start: async (input) => {
          const parsed = lookInput.safeParse(input);
          if (!parsed.success) return 'Diga o id da execução.';
          const run = await this.wait.execute(parsed.data.id, parsed.data.wait ?? false);
          return run.ok ? report(run.value) : run.error.message;
        },
      },
    ];
  }
}
