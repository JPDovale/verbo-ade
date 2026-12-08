import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AppTool, Chat, Launch } from '../../../../shared/schemas/chat.schema';
import type { AidPort } from '../../metrics/public.port';
import type { ApprovalToolsService } from './approval-tools.service';
import type { ContinueService } from './continue.service';
import type { SubagentsService } from './subagents.service';

/** Quem dá a `continue_agent` ao chat. */
type ResumeToolsService = Pick<ContinueService, 'execute'>;
/** Quem dá a `run_subagents` ao chat. */
type SubagentToolsService = Pick<SubagentsService, 'execute'>;
/** Quem dá a `request_approval` ao chat. */
type ApprovalRequestService = Pick<ApprovalToolsService, 'execute'>;

/**
 * As ferramentas com que um chat chama outras conversas, ou a pessoa, e espera por elas, além da
 * `delegate`: retomar a conversa de um agente que parou (a `continue_agent`), passar partes do
 * trabalho a subagentes (a `run_subagents`) e pedir à pessoa a aprovação de itens que um eval
 * apontou numa branch (a `request_approval`), cada uma quando o chat a ganha. Nas métricas, um
 * subagente não é uma execução sua: os tokens de cada turno dele entram na chamada do chat (`aid`).
 */
export class AidesService {
  constructor(
    private readonly resume: ResumeToolsService,
    private readonly subagents: SubagentToolsService,
    private readonly approvals?: ApprovalRequestService,
    private readonly aid?: AidPort,
  ) {}

  execute(chat: Chat, launch: Launch): Result<AppTool[], AppError> {
    const resume = this.resume.execute(chat, launch);
    if (!resume.ok) return resume;
    const helpers = this.subagents.execute(chat, this.counted(chat.id, launch));
    if (!helpers.ok) return helpers;
    const own = [resume.value, helpers.value].filter((tool) => tool !== null);
    return ok([...own, ...(this.approvals?.execute(chat) ?? [])]);
  }

  /** O `launch` dos subagentes do chat, com os tokens de cada turno somados na chamada dele. */
  private counted(caller: string, launch: Launch): Launch {
    const { aid } = this;
    if (aid === undefined) return launch;
    return async (id, text, before) => {
      const begun = await launch(id, text, before);
      if (!begun.ok) return begun;
      return ok(
        begun.value.then((reply) => {
          const tokens = reply.ok ? reply.value.tokens : undefined;
          if (tokens !== undefined) aid.aid(caller, tokens);
          return reply;
        }),
      );
    };
  }
}
