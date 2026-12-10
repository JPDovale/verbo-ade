import { z } from 'zod';
import { folderOf } from '../../../../shared/kernel/folder';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { GlanceService } from './glance.service';
import type { Health } from './health.service';
import type { Look, Service } from './look.service';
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

/** Onde a ferramenta age: a pasta, e quem a pediu por um caminho (na pasta do chat, ninguém). */
interface Place {
  readonly folder: string;
  readonly owner?: Owner;
}

/**
 * A pasta em que a ferramenta age: sem caminho, a do chat; com um, ele mesmo (relativo à pasta do
 * chat). Ao subir, o registro confere que ela é uma worktree do mesmo projeto e acha a raiz dela.
 */
function placeOf(chat: string, home: string, given: unknown): Place {
  const folder = folderOf(home, given);
  return folder === home ? { folder } : { folder, owner: { chat, home } };
}

/** Quanto esperar a aplicação subir, sem o agente dizer (em minutos). */
const DEFAULT_MINUTES = 15;
/** As linhas do fim da saída que vão junto quando a aplicação cai, ou não fica saudável, ao subir. */
const FAILED_LINES = 60;
/** As linhas do fim da saída no estado, sem o agente dizer. */
const DEFAULT_LINES = 40;

/** As últimas linhas de um texto (nenhuma, nada). */
function lastLines(text: string, count: number): string {
  if (count === 0) return '';
  return text.replace(/\n+$/, '').split('\n').slice(-count).join('\n');
}

/** Como a porta é conferida: o GET no caminho, ou só a conexão. */
function probeOf({ path }: Health): string {
  return path === null ? 'conexão' : `GET ${path}`;
}

/** A saúde de uma porta conferida, para o fim da linha dela. */
function healthText({ path, healthy }: Health): string {
  if (path === null)
    return healthy ? 'pronto (aceita conexão)' : 'sem resposta (não aceita conexão)';
  return healthy
    ? `pronto (GET ${path} respondeu)`
    : `sem resposta (GET ${path} ainda não devolve 2xx ou 3xx)`;
}

/**
 * Um serviço numa linha: o nome, a variável e o endereço (a porta que diz que a aplicação subiu,
 * marcada) e, se a porta foi conferida, se ela responde.
 */
function serviceLine(service: Service, health: readonly Health[]): string {
  const open = service.open ? ', a que diz que a aplicação subiu' : '';
  const checked = health.find((one) => one.variable === service.variable);
  const state = checked === undefined ? '' : ` — ${healthText(checked)}`;
  return `- ${service.name} (${service.variable}${open}): localhost:${String(service.port)}${state}`;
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
 * O aviso de quem está na fila, com o lugar dele (1: o próximo a subir): a do limite do projeto, ou a
 * do limite da máquina, quando o projeto tem vaga e só ela o barra.
 */
function queuedLine(sandbox: Sandbox, position: number | null): string {
  const place = position === null ? '' : ` (posição ${String(position)})`;
  if (sandbox.waitsFor === 'machine')
    return `Na fila do limite da máquina${place}: o projeto tem vaga, mas a máquina já tem o limite de sandboxes no ar, somando todos os projetos. Sobe sozinho quando um deles parar.`;
  return `Na fila${place}: o projeto já tem o limite de sandboxes no ar nesta máquina. Sobe sozinho quando um deles parar; pare outro com sandbox_stop se este for mais urgente.`;
}

/** De que fila é a espera: a do limite da máquina, ou a do projeto. */
function lineOf(sandbox: Sandbox): string {
  return sandbox.waitsFor === 'machine' ? 'da máquina' : 'do projeto';
}

/** O que se mostra de um sandbox: como ele está, os serviços, a fila e a saúde de cada porta. */
interface Shown {
  readonly sandbox: Sandbox;
  readonly services: readonly Service[];
  readonly containers: Containers;
  readonly position: number | null;
}

/**
 * O sandbox para o agente: o estado, o endereço, cada serviço com a porta dele (e se responde, nas
 * conferidas), os containers dos composes (ligados e desligados), a posição na fila e o erro.
 */
function describe(
  { sandbox, services, containers, position }: Shown,
  health: readonly Health[] = [],
): string {
  return [
    `Sandbox ${sandbox.name} (${sandbox.id}), branch ${sandbox.branch ?? sandbox.from}: ${sandbox.status}`,
    ...(sandbox.url === null ? [] : [`Endereço: ${sandbox.url}`]),
    ...(services.length === 0
      ? []
      : ['Serviços e portas:', ...services.map((service) => serviceLine(service, health))]),
    ...containerLines(containers),
    ...(sandbox.status === 'queued' ? [queuedLine(sandbox, position)] : []),
    ...(sandbox.error === null ? [] : [`Erro: ${sandbox.error}`]),
  ].join('\n');
}

/** Sem composes (o sandbox ainda não tem plano): nenhum container para mostrar. */
const NO_CONTAINERS: Containers = { on: [], off: [] };

/** O que dizer de uma pasta sem sandbox (ainda não subiu, ou a pessoa o apagou). */
const GONE = 'Esta pasta ainda não tem um sandbox: suba a aplicação com sandbox_start.';

/** O estado com o fim da saída da aplicação, quando há o que mostrar. */
function withLog(look: Look, lines: number, health: readonly Health[] = []): string {
  const head = describe(look, health);
  const tail = lastLines(look.log, lines);
  return tail === '' ? head : `${head}\n\nSaída:\n\`\`\`\n${tail}\n\`\`\``;
}

/** Os nomes das portas conferidas, juntos (nenhuma, nada). */
function namesOf(health: readonly Health[]): string {
  return health.map((one) => `${one.name} (${probeOf(one)})`).join(', ');
}

/** Como a subida acabou: caída ou parada, com o fim da saída; no ar, o estado, com a saúde. */
function settled(look: Look, health: readonly Health[]): string {
  const { status } = look.sandbox;
  if (status === 'failed' || status === 'stopped') return withLog(look, FAILED_LINES);
  const all =
    health.length === 0 ? '' : `\n\nTodos os serviços conferidos respondem: ${namesOf(health)}.`;
  return `${describe(look, health)}${all}`;
}

/**
 * Sem tudo de pé no tempo dado: ainda na fila (com a posição), ou quem respondeu e quem não, com o
 * fim da saída (onde está o motivo de quem não subiu).
 */
function late(look: Look, health: readonly Health[], minutes: number): string {
  const waited = `${String(minutes)} min`;
  if (look.sandbox.status === 'queued')
    return `Depois de ${waited}, o sandbox ainda espera na fila do limite ${lineOf(look.sandbox)}: nada subiu. Chame sandbox_start de novo para seguir esperando.\n\n${describe(look)}`;
  const ready = health.filter((one) => one.healthy);
  const missing = health.filter((one) => !one.healthy);
  const lines = [
    `Depois de ${waited}, a aplicação ainda não está toda de pé (${look.sandbox.status}).`,
    ...(ready.length === 0 ? [] : [`Prontos: ${namesOf(ready)}.`]),
    ...(missing.length === 0 ? [] : [`Sem resposta: ${namesOf(missing)}.`]),
    'O motivo costuma estar no fim da saída, abaixo. Chame sandbox_start de novo para seguir esperando.',
  ];
  return `${lines.join('\n')}\n\n${withLog(look, FAILED_LINES, health)}`;
}

/**
 * As ferramentas de sandbox de um chat num projeto, sobre a pasta em que ele trabalha (a cópia da
 * tarefa, ou a pasta do projeto): `sandbox_start` sobe a aplicação dela como a receita do projeto
 * diz (o setup na primeira vez, as portas e os containers só dela, sem cópia nem branch nova) e
 * devolve, com os serviços saudáveis (as portas com `health` na receita respondendo), o endereço e
 * cada serviço com a porta, para o agente testar à mão (com `services`, só os serviços dos composes
 * que ele escolheu sobem, e a escolha fica gravada); no ar, ela não sobe de novo: confere a saúde e
 * devolve; sem tudo de pé no tempo, diz quem respondeu e quem não, com o fim da saída, ou a posição
 * na fila do limite do projeto. `sandbox_status` diz como ela está, com a saúde de cada serviço e
 * o fim da saída; `sandbox_stop` a para, com os containers. As três aceitam
 * `path`: a raiz de outra worktree do mesmo projeto (a que o agente criou para iterar, por exemplo),
 * em vez da pasta do chat; a pasta assim subida fica anotada como do chat, para a seção lateral dele
 * a mostrar. Fora de um projeto, nenhuma.
 */
export class ToolsService {
  constructor(
    private readonly glance: GlanceService,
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
    const placed = (input: Record<string, unknown>) => placeOf(chat.id, home, input.path);
    return [
      {
        name: 'sandbox_start',
        description: `Sobe a aplicação d${where} (ou da worktree do projeto que você der em \`path\`), como a receita do projeto (.verbo/sandbox.yaml) diz: o setup na primeira vez, as portas e os containers só dela, sem cópia nem branch nova. Com \`services\`, só esses serviços dos composes sobem (e os de que dependem): a máquina é dividida com outras execuções, então ligue só o que vai usar. Só devolve quando a aplicação está saudável: cada serviço que a receita diz como conferir (o \`health\` de cada porta, como o /health da API) e a porta que diz que ela subiu respondendo; aí devolve o endereço, cada serviço com a porta dele e se responde, e os containers ligados e desligados, para você testar à mão (pelo navegador, por requisições). Não espere com curl nem com sleep: quando ela devolve, os serviços respondem. Sem tudo de pé em \`timeoutMinutes\`, a resposta diz quem respondeu e quem não, com o fim da saída (o motivo), ou a posição na fila do limite do projeto; chame de novo para seguir esperando. Já no ar com a mesma escolha (numa nova rodada, com o código mudado), não sobe de novo: confere a saúde e devolve. Pare com sandbox_stop (com o mesmo \`path\`) quando terminar.`,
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
          return risen.ok ? await this.risen(risen.value, minutes) : risen.error.message;
        },
      },
      {
        name: 'sandbox_status',
        description: `Como está a aplicação d${where} (ou da worktree dada em \`path\`): parada, subindo, no ar ou caída (na fila, a posição), o endereço, os serviços com as portas e se cada porta conferida responde agora, os containers dos composes (ligados e desligados, pelos nomes que sandbox_start aceita em \`services\`) e o fim do que ela escreveu.`,
        input: statusInput,
        start: (input) => {
          const parsed = statusInput.safeParse(input);
          const lines = (parsed.success ? parsed.data.lines : undefined) ?? DEFAULT_LINES;
          return this.status(placed(input).folder, lines);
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
    const current = await this.glance.execute(folder);
    if (current === null) return GONE;
    const stopped = await this.stop.execute(current.look.sandbox.id);
    return stopped.ok
      ? describe({ ...current.look, sandbox: stopped.value })
      : stopped.error.message;
  }

  /** Como a subida ficou, para o agente. */
  private async risen(risen: Risen, minutes: number): Promise<string> {
    switch (risen.kind) {
      case 'asked':
        return await this.described(risen.sandbox, risen.path);
      case 'settled':
        return settled(risen.look, risen.health);
      case 'late':
        return late(risen.look, risen.health, minutes);
      case 'gone':
        return GONE;
    }
  }

  /** O sandbox dado, com os serviços da cópia, as portas deles e a posição na fila. */
  private async described(sandbox: Sandbox, path: string): Promise<string> {
    const current = (await this.glance.execute(path))?.look;
    return describe({
      sandbox,
      services: current?.services ?? [],
      containers: current?.containers ?? NO_CONTAINERS,
      position: current?.position ?? null,
    });
  }

  /** O estado de agora, com a saúde de cada porta (subindo ou no ar) e o fim da saída. */
  private async status(path: string, lines: number): Promise<string> {
    const current = await this.glance.execute(path);
    return current === null ? GONE : withLog(current.look, lines, current.health);
  }
}
