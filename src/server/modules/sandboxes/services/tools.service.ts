import { z } from 'zod';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { Look, LookService, Service } from './look.service';
import type { Containers } from './plan.service';
import type { Owner } from './register.service';
import type { Risen, RiseService } from './rise.service';
import type { StopService } from './stop.service';
import type { SwitchService } from './switch.service';

const pathField = z
  .string()
  .trim()
  .min(1)
  .optional()
  .describe(
    'A pasta da aplicação, quando não é a deste chat: a raiz de outra worktree do mesmo projeto (uma que você criou, por exemplo), absoluta ou relativa à pasta do chat. Sem ele, a pasta do chat.',
  );

const startInput = z.object({
  path: pathField,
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
  services: z
    .array(z.string().trim().min(1))
    .optional()
    .describe(
      'Os serviços dos composes da receita que sobem (postgres, redis…): só eles e os de que dependem; os outros ficam desligados. Escolha só o que o teste precisa: serviços pesados (inferência de embeddings, observabilidade) só quando forem usados. Fica gravado para as próximas subidas; mudar com a aplicação no ar a sobe de novo. Sem ele, a escolha da última subida (todos, na primeira). Os nomes vêm em sandbox_status.',
    ),
  allServices: z
    .boolean()
    .optional()
    .describe(
      'Com true, volta a subir todos os serviços dos composes (desfaz a escolha de services).',
    ),
});

const statusInput = z.object({
  path: pathField,
  lines: z
    .number()
    .int()
    .min(0)
    .max(400)
    .optional()
    .describe('Quantas linhas do fim da saída da aplicação trazer (40, sem ele).'),
});

const stopInput = z.object({ path: pathField });

/** Se o caminho já é absoluto (`/repos/loja`, `C:\\repos\\loja`). */
function absolute(given: string): boolean {
  return /^(?:[A-Za-z]:)?[\\/]/.test(given);
}

/** O caminho dado, se o agente deu um, do jeito que a entrada veio. */
function pathOf(input: Record<string, unknown>): string | undefined {
  const given = input.path;
  return typeof given === 'string' && given.trim() !== '' ? given.trim() : undefined;
}

/** Onde a ferramenta age: a pasta, e quem a pediu por um caminho (na pasta do chat, ninguém). */
interface Place {
  readonly folder: string;
  readonly owner?: Owner;
}

/**
 * A pasta em que a ferramenta age: sem caminho, a do chat; com um, ele mesmo (relativo à pasta do
 * chat). Ao subir, o registro confere que ela é uma worktree do mesmo projeto e acha a raiz dela.
 */
function placeOf(chat: string, home: string, given: string | undefined): Place {
  if (given === undefined) return { folder: home };
  const folder = absolute(given) ? given : `${home.replace(/[\\/]+$/, '')}/${given}`;
  return folder === home ? { folder } : { folder, owner: { chat, home } };
}

/** Quanto esperar a aplicação subir, sem o agente dizer (em minutos). */
const DEFAULT_MINUTES = 15;
/** As linhas do fim da saída que vão junto quando a aplicação cai ao subir. */
const FAILED_LINES = 60;
/** As linhas do fim da saída no estado, sem o agente dizer. */
const DEFAULT_LINES = 40;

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

/** Os serviços dos composes numa linha: os que sobem e, se há, os desligados (nada, sem composes). */
function containerLines({ on, off }: Containers): string[] {
  if (on.length === 0 && off.length === 0) return [];
  const none = on.length === 0 ? 'nenhum' : on.join(', ');
  return [
    `Containers dos composes: ${none}`,
    ...(off.length === 0 ? [] : [`Desligados (suba com services para ligar): ${off.join(', ')}`]),
  ];
}

/**
 * O sandbox para o agente: o estado, o endereço, cada serviço com a porta dele, os containers dos
 * composes (ligados e desligados) e o erro.
 */
function describe(sandbox: Sandbox, services: readonly Service[], containers: Containers): string {
  return [
    `Sandbox ${sandbox.name} (${sandbox.id}), branch ${sandbox.branch ?? sandbox.from}: ${sandbox.status}`,
    ...(sandbox.url === null ? [] : [`Endereço: ${sandbox.url}`]),
    ...(services.length === 0 ? [] : ['Serviços e portas:', ...services.map(serviceLine)]),
    ...containerLines(containers),
    ...(sandbox.status === 'queued' ? [QUEUED] : []),
    ...(sandbox.error === null ? [] : [`Erro: ${sandbox.error}`]),
  ].join('\n');
}

/** O aviso de quem está na fila do limite do projeto. */
const QUEUED =
  'Na fila: o projeto já tem o limite de sandboxes no ar nesta máquina. Sobe sozinho quando um deles parar; pare outro com sandbox_stop se este for mais urgente.';

/** Sem composes (o sandbox ainda não tem plano): nenhum container para mostrar. */
const NO_CONTAINERS: Containers = { on: [], off: [] };

/** O que dizer de uma pasta sem sandbox (ainda não subiu, ou a pessoa o apagou). */
const GONE = 'Esta pasta ainda não tem um sandbox: suba a aplicação com sandbox_start.';

/** O estado com o fim da saída da aplicação, quando há o que mostrar. */
function withLog({ sandbox, services, containers, log }: Look, lines: number): string {
  const head = describe(sandbox, services, containers);
  const tail = lastLines(log, lines);
  return tail === '' ? head : `${head}\n\nSaída:\n\`\`\`\n${tail}\n\`\`\``;
}

/** Como a subida acabou: caída ou parada, com o fim da saída; no ar, o estado. */
function settled(look: Look): string {
  const { status } = look.sandbox;
  return status === 'failed' || status === 'stopped'
    ? withLog(look, FAILED_LINES)
    : describe(look.sandbox, look.services, look.containers);
}

/**
 * As ferramentas de sandbox de um chat num projeto, sobre a pasta em que ele trabalha (a cópia da
 * tarefa, ou a pasta do projeto): `sandbox_start` sobe a aplicação dela como a receita do projeto
 * diz (o setup na primeira vez, as portas e os containers só dela, sem cópia nem branch nova) e
 * devolve o endereço e cada serviço com a porta, para o agente testar à mão (com `services`, só os
 * serviços dos composes que ele escolheu sobem, e a escolha fica gravada); `sandbox_status` diz
 * como ela está, com o fim da saída; `sandbox_stop` a para, com os containers. As três aceitam
 * `path`: a raiz de outra worktree do mesmo projeto (a que o agente criou para iterar, por exemplo),
 * em vez da pasta do chat; a pasta assim subida fica anotada como do chat, para a seção lateral dele
 * a mostrar. Fora de um projeto, nenhuma.
 */
export class ToolsService {
  constructor(
    private readonly look: LookService,
    private readonly change: SwitchService,
    private readonly rise: RiseService,
    private readonly stop: StopService,
  ) {}

  execute(chat: Chat): AppTool[] {
    const home = chat.worktree?.path ?? chat.project;
    if (home === undefined) return [];
    const where =
      chat.worktree === undefined
        ? 'a pasta do projeto, na branch em que ela está'
        : `a cópia de trabalho desta tarefa (branch ${chat.worktree.branch})`;
    const placed = (input: Record<string, unknown>) => placeOf(chat.id, home, pathOf(input));
    return [
      {
        name: 'sandbox_start',
        description: `Sobe a aplicação d${where} (ou da worktree do projeto que você der em \`path\`), como a receita do projeto (.verbo/sandbox.yaml) diz: o setup na primeira vez, as portas e os containers só dela, sem cópia nem branch nova. Com \`services\`, só esses serviços dos composes sobem (e os de que dependem): a máquina é dividida com outras execuções, então ligue só o que vai usar. Espera ela responder e devolve o endereço, cada serviço com a porta dele e os containers ligados e desligados, para você testar à mão (pelo navegador, por requisições). Já no ar com a mesma escolha, devolve como está. Pare com sandbox_stop (com o mesmo \`path\`) quando terminar.`,
        input: startInput,
        start: async (input) => {
          const parsed = startInput.safeParse(input);
          const wanted = parsed.success ? parsed.data : {};
          const minutes = wanted.timeoutMinutes ?? DEFAULT_MINUTES;
          const { folder, owner } = placed(input);
          // A escolha dos serviços vem antes: mudou com a aplicação no ar, ela para e sobe de novo.
          const services = wanted.allServices === true ? null : wanted.services;
          if (services !== undefined) {
            const changed = await this.change.execute(folder, services, owner);
            if (!changed.ok) return changed.error.message;
          }
          const risen = await this.rise.execute(
            folder,
            { wait: wanted.wait ?? true, minutes },
            owner,
          );
          return risen.ok ? this.risen(risen.value, minutes) : risen.error.message;
        },
      },
      {
        name: 'sandbox_status',
        description: `Como está a aplicação d${where} (ou da worktree dada em \`path\`): parada, subindo, no ar ou caída, o endereço, os serviços com as portas, os containers dos composes (ligados e desligados, pelos nomes que sandbox_start aceita em \`services\`) e o fim do que ela escreveu.`,
        input: statusInput,
        start: (input) => {
          const parsed = statusInput.safeParse(input);
          const lines = (parsed.success ? parsed.data.lines : undefined) ?? DEFAULT_LINES;
          return Promise.resolve(this.status(placed(input).folder, lines));
        },
      },
      {
        name: 'sandbox_stop',
        description: `Para a aplicação d${where} (ou da worktree dada em \`path\`) e os containers dela. A pasta e as portas continuam: subir de novo volta às mesmas portas.`,
        input: stopInput,
        start: (input) => this.stopped(placed(input).folder),
      },
    ];
  }

  /** Para a aplicação da pasta, se ela tem um sandbox. */
  private async stopped(folder: string): Promise<string> {
    const current = this.look.execute(folder);
    if (current === null) return GONE;
    const stopped = await this.stop.execute(current.sandbox.id);
    return stopped.ok
      ? describe(stopped.value, current.services, current.containers)
      : stopped.error.message;
  }

  /** Como a subida ficou, para o agente. */
  private risen(risen: Risen, minutes: number): string {
    switch (risen.kind) {
      case 'asked':
        return this.described(risen.sandbox, risen.path);
      case 'settled':
        return settled(risen.look);
      case 'late':
        return `A aplicação ainda não respondeu depois de ${String(minutes)} min.\n\n${this.status(risen.path, DEFAULT_LINES)}`;
      case 'gone':
        return GONE;
    }
  }

  /** O sandbox dado, com os serviços da cópia e as portas deles. */
  private described(sandbox: Sandbox, path: string): string {
    const current = this.look.execute(path);
    return describe(sandbox, current?.services ?? [], current?.containers ?? NO_CONTAINERS);
  }

  /** O estado de agora, com o fim da saída. */
  private status(path: string, lines: number): string {
    const current = this.look.execute(path);
    return current === null ? GONE : withLog(current, lines);
  }
}
