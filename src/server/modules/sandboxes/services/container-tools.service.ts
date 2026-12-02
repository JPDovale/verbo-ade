import { z } from 'zod';
import { folderOf } from '../../../../shared/kernel/folder';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { SandboxApp, SandboxContainer } from '../../../../shared/schemas/sandbox.schema';
import type { ChoiceService } from './choice.service';
import type { HaltService } from './halt.service';
import type { PartsService } from './parts.service';
import type { LookService } from './look.service';

const pathField = z
  .string()
  .trim()
  .min(1)
  .optional()
  .describe(
    'A pasta da aplicação, quando não é a deste chat: a raiz de outra worktree do mesmo projeto, absoluta ou relativa à pasta do chat. Sem ele, a pasta do chat.',
  );

const selectInput = z.object({
  path: pathField,
  services: z
    .array(z.string().trim().min(1))
    .optional()
    .describe(
      'Os serviços dos composes que sobem na próxima subida (e os de que eles dependem). Os nomes vêm em sandbox_status.',
    ),
  allServices: z
    .boolean()
    .optional()
    .describe('Com true, a próxima subida volta a subir todos os serviços dos composes.'),
  apps: z
    .array(z.string().trim().min(1))
    .optional()
    .describe(
      'As partes da aplicação com comando próprio (um front, a API) que sobem na próxima subida, pela variável da porta (WEB_PORT). As que existem vêm na resposta.',
    ),
  allApps: z
    .boolean()
    .optional()
    .describe('Com true, a próxima subida volta a subir todas as partes da aplicação.'),
});

const stopInput = z.object({
  path: pathField,
  services: z
    .array(z.string().trim().min(1))
    .min(1)
    .describe('Os serviços dos composes a parar (os nomes vêm em sandbox_status).'),
});

/** O que dizer de uma pasta sem sandbox (ainda não subiu, ou a pessoa o apagou). */
const GONE = 'Esta pasta ainda não tem um sandbox: suba a aplicação com sandbox_start.';

/** Se o serviço sobe na próxima subida: marcado, por um marcado depender dele, ou não. */
function nextOf({ chosen, needed }: SandboxContainer): string {
  if (chosen) return 'sobe na próxima';
  return needed ? 'sobe na próxima (dependência)' : 'não sobe na próxima';
}

/** Um serviço numa linha: no ar ou parado, e se sobe na próxima subida. */
function containerLine(container: SandboxContainer): string {
  return `- ${container.name}: ${container.running ? 'no ar' : 'parado'}, ${nextOf(container)}`;
}

/** Os serviços dos composes do sandbox, um por linha (sem composes, o aviso). */
function containerLines(containers: readonly SandboxContainer[]): string {
  if (containers.length === 0)
    return 'A receita do projeto não tem composes: não há serviços para escolher nem parar.';
  return ['Serviços dos composes:', ...containers.map(containerLine)].join('\n');
}

/** As partes da aplicação com comando próprio, uma por linha (sem nenhuma, nada). */
function appLines(apps: readonly SandboxApp[]): string {
  if (apps.length === 0) return '';
  const lines = apps.map(
    ({ env, name, chosen }) =>
      `- ${env}${name === env ? '' : ` (${name})`}: ${chosen ? 'sobe na próxima' : 'não sobe na próxima'}`,
  );
  return ['', '', 'Partes da aplicação com comando próprio:', ...lines].join('\n');
}

/** O que mudar numa escolha: `null` (todos), a lista, ou nada (fica como está). */
function changeOf(all: boolean | undefined, names: readonly string[] | undefined) {
  return all === true ? null : names;
}

/**
 * As ferramentas dos containers do sandbox de um chat num projeto, sobre a pasta em que ele trabalha
 * (ou a worktree dada em `path`): `sandbox_select_services` grava quais serviços dos composes (e
 * quais partes da aplicação com comando próprio) sobem na próxima subida, sem ligar nem desligar
 * nada agora; `sandbox_stop_services` para só os
 * containers dos serviços dados, com a aplicação e os outros no ar. As duas devolvem cada serviço:
 * no ar ou parado, e se sobe na próxima. Fora de um projeto, nenhuma.
 */
export class ContainerToolsService {
  constructor(
    private readonly look: LookService,
    private readonly parts: PartsService,
    private readonly choice: ChoiceService,
    private readonly halt: HaltService,
  ) {}

  execute(chat: Chat): AppTool[] {
    const home = chat.worktree?.path ?? chat.project;
    if (home === undefined) return [];
    return [
      {
        name: 'sandbox_select_services',
        description:
          'Grava o que sobe na próxima subida do sandbox desta pasta (ou da worktree dada em `path`): os serviços dos composes da receita (só os de `services` e os de que eles dependem, ou todos com `allServices`) e as partes da aplicação com comando próprio, como cada front (só as de `apps`, pela variável da porta, ou todas com `allApps`). O que não vier fica como está. Não liga nem desliga nada agora: um serviço desmarcado que está no ar continua no ar (pare com sandbox_stop_services). Devolve cada serviço, no ar ou parado, e se sobe na próxima, e cada parte da aplicação.',
        input: selectInput,
        start: (input) => {
          const parsed = selectInput.safeParse(input);
          if (!parsed.success) return Promise.resolve(parsed.error.message);
          const wanted = parsed.data;
          return this.selected(folderOf(home, input.path), {
            services: changeOf(wanted.allServices, wanted.services),
            apps: changeOf(wanted.allApps, wanted.apps),
          });
        },
      },
      {
        name: 'sandbox_stop_services',
        description:
          'Para só os containers dos serviços dados dos composes do sandbox desta pasta (ou da worktree dada em `path`): a aplicação e os outros containers continuam no ar, e a escolha da próxima subida fica como está. Use para liberar a máquina de um serviço pesado que não vai mais usar. Devolve os que pararam e cada serviço, no ar ou parado.',
        input: stopInput,
        start: (input) => {
          const parsed = stopInput.safeParse(input);
          if (!parsed.success) return Promise.resolve(parsed.error.message);
          return this.stopped(folderOf(home, input.path), parsed.data.services);
        },
      },
    ];
  }

  /** Grava as escolhas dadas do sandbox da pasta e diz como tudo ficou. */
  private async selected(
    folder: string,
    wanted: {
      readonly services: readonly string[] | null | undefined;
      readonly apps: readonly string[] | null | undefined;
    },
  ): Promise<string> {
    const current = this.look.execute(folder);
    if (current === null) return GONE;
    const chosen = this.choice.execute(current.sandbox.id, wanted);
    if (!chosen.ok) return chosen.error.message;
    return await this.listed(current.sandbox.id, '');
  }

  /** Para os serviços dados do sandbox da pasta e diz como eles ficaram. */
  private async stopped(folder: string, services: readonly string[]): Promise<string> {
    const current = this.look.execute(folder);
    if (current === null) return GONE;
    const halted = await this.halt.execute(current.sandbox.id, services);
    if (!halted.ok) return halted.error.message;
    const head =
      halted.value.length === 0
        ? 'Nenhum desses serviços estava no ar.'
        : `Parados: ${halted.value.join(', ')}.`;
    return await this.listed(current.sandbox.id, `${head}\n\n`);
  }

  /** Os serviços e as partes da aplicação do sandbox, depois do que vem antes. */
  private async listed(id: string, before: string): Promise<string> {
    const parts = await this.parts.execute(id);
    if (!parts.ok) return `${before}${parts.error.message}`;
    return `${before}${containerLines(parts.value.containers)}${appLines(parts.value.apps)}`;
  }
}
