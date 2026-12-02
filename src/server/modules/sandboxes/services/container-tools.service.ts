import { z } from 'zod';
import { folderOf } from '../../../../shared/kernel/folder';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { SandboxContainer } from '../../../../shared/schemas/sandbox.schema';
import type { ContainersService } from './containers.service';
import type { HaltService } from './halt.service';
import type { LookService } from './look.service';
import type { SelectService } from './select.service';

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

/**
 * As ferramentas dos containers do sandbox de um chat num projeto, sobre a pasta em que ele trabalha
 * (ou a worktree dada em `path`): `sandbox_select_services` grava quais serviços dos composes sobem
 * na próxima subida, sem ligar nem desligar nada agora; `sandbox_stop_services` para só os
 * containers dos serviços dados, com a aplicação e os outros no ar. As duas devolvem cada serviço:
 * no ar ou parado, e se sobe na próxima. Fora de um projeto, nenhuma.
 */
export class ContainerToolsService {
  constructor(
    private readonly look: LookService,
    private readonly containers: ContainersService,
    private readonly select: SelectService,
    private readonly halt: HaltService,
  ) {}

  execute(chat: Chat): AppTool[] {
    const home = chat.worktree?.path ?? chat.project;
    if (home === undefined) return [];
    return [
      {
        name: 'sandbox_select_services',
        description:
          'Grava quais serviços dos composes da receita sobem na próxima subida do sandbox desta pasta (ou da worktree dada em `path`): só os de `services` e os de que eles dependem, ou todos com `allServices`. Não liga nem desliga nada agora: um serviço desmarcado que está no ar continua no ar (pare com sandbox_stop_services). Devolve cada serviço, no ar ou parado, e se sobe na próxima.',
        input: selectInput,
        start: (input) => {
          const parsed = selectInput.safeParse(input);
          const wanted = parsed.success ? parsed.data : {};
          const services = wanted.allServices === true ? null : (wanted.services ?? null);
          return this.selected(folderOf(home, input.path), services);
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

  /** Grava a escolha do sandbox da pasta e diz como os serviços ficaram. */
  private async selected(folder: string, services: readonly string[] | null): Promise<string> {
    const current = this.look.execute(folder);
    if (current === null) return GONE;
    const chosen = this.select.execute(current.sandbox.id, services);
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

  /** Os serviços do sandbox, depois do que vem antes. */
  private async listed(id: string, before: string): Promise<string> {
    const containers = await this.containers.execute(id);
    return containers.ok
      ? `${before}${containerLines(containers.value)}`
      : `${before}${containers.error.message}`;
  }
}
