import { z } from 'zod';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { Look, LookService, Service } from './look.service';
import type { StartService } from './start.service';
import type { StopService } from './stop.service';

const startInput = z.object({
  wait: z
    .boolean()
    .optional()
    .describe('Esperar a aplicação responder (o padrão); com false, só manda subir.'),
  timeoutMinutes: z
    .number()
    .int()
    .min(1)
    .max(60)
    .optional()
    .describe('Quanto esperar, no máximo, em minutos (15, sem ele).'),
});

const statusInput = z.object({
  lines: z
    .number()
    .int()
    .min(0)
    .max(400)
    .optional()
    .describe('Quantas linhas do fim da saída da aplicação trazer (40, sem ele).'),
});

const stopInput = z.object({});

/** Entre uma olhada no estado e outra, enquanto a aplicação sobe. */
const POLL_MS = 2000;
/** Quanto esperar a aplicação subir, sem o agente dizer (em minutos). */
const DEFAULT_MINUTES = 15;
/** As linhas do fim da saída que vão junto quando a aplicação cai ao subir. */
const FAILED_LINES = 60;
/** As linhas do fim da saída no estado, sem o agente dizer. */
const DEFAULT_LINES = 40;

/** Os estados em que a subida acabou: no ar, caída ou parada. */
const SETTLED: readonly Sandbox['status'][] = ['running', 'failed', 'stopped'];

/** As últimas linhas de um texto (nenhuma, nada). */
function lastLines(text: string, count: number): string {
  if (count === 0) return '';
  return text.replace(/\n+$/, '').split('\n').slice(-count).join('\n');
}

/** Um serviço numa linha: o nome, a variável e o endereço (a porta que diz que a aplicação subiu, marcada). */
function serviceLine(service: Service): string {
  const open = service.open ? ', a que diz que a aplicação subiu' : '';
  return `- ${service.name} (${service.variable}${open}): localhost:${String(service.port)}`;
}

/** O sandbox para o agente: o estado, o endereço, cada serviço com a porta dele e o erro. */
function describe(sandbox: Sandbox, services: readonly Service[]): string {
  return [
    `Sandbox ${sandbox.name} (${sandbox.id}), branch ${sandbox.branch ?? sandbox.from}: ${sandbox.status}`,
    ...(sandbox.url === null ? [] : [`Endereço: ${sandbox.url}`]),
    ...(services.length === 0 ? [] : ['Serviços e portas:', ...services.map(serviceLine)]),
    ...(sandbox.error === null ? [] : [`Erro: ${sandbox.error}`]),
  ].join('\n');
}

/** O que dizer quando a cópia deixou de ser um sandbox (a pessoa o apagou). */
const GONE = 'A cópia de trabalho desta tarefa não é mais um sandbox: ela foi apagada.';

/** O estado com o fim da saída da aplicação, quando há o que mostrar. */
function withLog({ sandbox, services, log }: Look, lines: number): string {
  const head = describe(sandbox, services);
  const tail = lastLines(log, lines);
  return tail === '' ? head : `${head}\n\nSaída:\n\`\`\`\n${tail}\n\`\`\``;
}

/** Como a subida acabou: caída ou parada, com o fim da saída; no ar, o estado. */
function settled(look: Look): string {
  const { status } = look.sandbox;
  return status === 'failed' || status === 'stopped'
    ? withLog(look, FAILED_LINES)
    : describe(look.sandbox, look.services);
}

/**
 * As ferramentas de sandbox de um chat que trabalha na cópia de uma tarefa: `sandbox_start` sobe a
 * aplicação dessa cópia como a receita do projeto diz (o setup na primeira vez, as portas e os
 * containers só dela) e devolve o endereço e as portas, para o agente testar à mão; `sandbox_status`
 * diz como ela está, com o fim da saída; `sandbox_stop` a para, com os containers. Fora da cópia de
 * uma tarefa registrada como sandbox, nenhuma.
 */
export class ToolsService {
  constructor(
    private readonly look: LookService,
    private readonly start: StartService,
    private readonly stop: StopService,
    private readonly clock: ClockProvider,
  ) {}

  execute(chat: Chat): AppTool[] {
    const { worktree } = chat;
    if (worktree === undefined) return [];
    const found = this.look.execute(worktree.path);
    if (found === null) return [];
    const { id } = found.sandbox;
    const where = `a cópia de trabalho desta tarefa (branch ${worktree.branch})`;
    return [
      {
        name: 'sandbox_start',
        description: `Sobe a aplicação d${where} como a receita do projeto (.verbo/sandbox.yaml) diz: o setup na primeira vez, as portas e os containers só dela. Espera ela responder e devolve o endereço e as portas (uma por variável), para você testar à mão (pelo navegador, por requisições). Já no ar, devolve como está. Pare com sandbox_stop quando terminar.`,
        input: startInput,
        start: (input) => {
          const parsed = startInput.safeParse(input);
          const wanted = parsed.success ? parsed.data : {};
          const minutes = wanted.timeoutMinutes ?? DEFAULT_MINUTES;
          return this.started(id, worktree.path, wanted.wait ?? true, minutes);
        },
      },
      {
        name: 'sandbox_status',
        description: `Como está a aplicação d${where}: parada, subindo, no ar ou caída, o endereço, as portas e o fim do que ela escreveu.`,
        input: statusInput,
        start: (input) => {
          const parsed = statusInput.safeParse(input);
          const lines = (parsed.success ? parsed.data.lines : undefined) ?? DEFAULT_LINES;
          return Promise.resolve(this.status(worktree.path, lines));
        },
      },
      {
        name: 'sandbox_stop',
        description: `Para a aplicação d${where} e os containers dela. A cópia e as portas continuam: subir de novo volta às mesmas portas.`,
        input: stopInput,
        start: async () => {
          const stopped = await this.stop.execute(id);
          return stopped.ok ? this.described(stopped.value, worktree.path) : stopped.error.message;
        },
      },
    ];
  }

  /** Manda subir e, se pedirem, espera a subida acabar (no ar, caída ou parada) ou o tempo passar. */
  private async started(id: string, path: string, wait: boolean, minutes: number): Promise<string> {
    const begun = await this.start.execute(id);
    if (!begun.ok) return begun.error.message;
    // Sem esperar, ou já no ar: como está agora.
    if (!wait || begun.value.status === 'running') return this.described(begun.value, path);
    const looks = Math.max(1, Math.ceil((minutes * 60_000) / POLL_MS));
    for (let look = 1; look <= looks; look += 1) {
      const slept = await this.clock.sleep(POLL_MS);
      if (!slept.ok) return slept.error.message;
      const current = this.look.execute(path);
      if (current === null) return GONE;
      if (SETTLED.includes(current.sandbox.status)) return settled(current);
    }
    return `A aplicação ainda não respondeu depois de ${String(minutes)} min.\n\n${this.status(path, DEFAULT_LINES)}`;
  }

  /** O sandbox dado, com os serviços da cópia e as portas deles. */
  private described(sandbox: Sandbox, path: string): string {
    return describe(sandbox, this.look.execute(path)?.services ?? []);
  }

  /** O estado de agora, com o fim da saída. */
  private status(path: string, lines: number): string {
    const current = this.look.execute(path);
    return current === null ? GONE : withLog(current, lines);
  }
}
