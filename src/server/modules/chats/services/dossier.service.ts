import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { ExecutionSpec, SpecVersion } from '../../../../shared/schemas/spec.schema';
import type { ReadService } from './read.service';
import type { SpecService } from './spec.service';
import type { SpecifyService } from './specify.service';

/** O tamanho máximo do texto de um pull request no GitHub. */
const BODY_LIMIT = 65_536;
/** A folga deixada no texto do pull request (o aviso do corte, o que o GitHub conta a mais). */
const MARGIN = 1_000;

/** Uma versão da spec, numa linha do histórico. */
function versionLine({ version, at, agent, note }: SpecVersion): string {
  const who = agent === undefined ? '' : ` (${agent})`;
  return `- Versão ${String(version)}, ${at}${who}${note === undefined ? '' : `: ${note}`}`;
}

/**
 * O texto do pull request com a spec da execução no fim, numa seção recolhível: o histórico das
 * versões (quando houve mais de uma) e o texto da atual, cortado se não couber no limite do GitHub.
 */
function attached(body: string, spec: ExecutionSpec): string {
  const count = spec.versions.length;
  const of = count > 1 ? ` de ${String(count)}` : '';
  const head = `<details>\n<summary>Spec da tarefa (versão ${String(spec.version)}${of})</summary>\n\n`;
  const history = count > 1 ? `${spec.versions.map(versionLine).join('\n')}\n\n---\n\n` : '';
  const tail = '\n\n</details>\n';
  const lead = `${body.trimEnd()}\n\n`;
  const room = BODY_LIMIT - MARGIN - lead.length - head.length - history.length - tail.length;
  const text =
    spec.text.length <= room
      ? spec.text
      : `${spec.text.slice(0, Math.max(0, room))}\n\n[…cortada: a spec inteira fica na execução, no Verbo ADE]`;
  return `${lead}${head}${history}${text}${tail}`;
}

/**
 * O que a execução registra e consulta além do código: a leitura das outras conversas do projeto
 * (`read_conversation`), a spec da tarefa (`write_spec`) e a spec no pull request, que o
 * `open_pull_request` passa a levar no fim do texto. Sem a spec (montagens antigas, specs de teste),
 * fica só a leitura.
 */
export class DossierService {
  constructor(
    private readonly read: ReadService,
    private readonly specify?: SpecifyService,
    private readonly spec?: SpecService,
  ) {}

  /** As ferramentas da bancada do chat, com a spec no pull request, mais as da execução. */
  execute(chat: Chat, bench: readonly AppTool[]): AppTool[] {
    const own = [this.read.execute(chat), this.specify?.execute(chat) ?? null];
    return [
      ...bench.map((tool) => this.attaching(chat, tool)),
      ...own.filter((tool) => tool !== null),
    ];
  }

  /** O `open_pull_request` que leva a spec da execução do chat (as outras ferramentas, como vêm). */
  private attaching(chat: Chat, tool: AppTool): AppTool {
    const { spec } = this;
    if (tool.name !== 'open_pull_request' || spec === undefined) return tool;
    return {
      ...tool,
      description: `${tool.description} Quando a execução tem spec (a da write_spec), ela vai junto, numa seção recolhível no fim do texto: não a cole no body.`,
      start: (input) => {
        const body = input['body'];
        const current = spec.execute({ id: chat.id });
        if (typeof body !== 'string' || !current.ok || current.value === null)
          return tool.start(input);
        return tool.start({ ...input, body: attached(body, current.value) });
      },
    };
  }
}
