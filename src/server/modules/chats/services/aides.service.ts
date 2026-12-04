import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AppTool, Chat, Launch } from '../../../../shared/schemas/chat.schema';
import type { ApprovalToolsService } from '../../approvals/services/approval-tools.service';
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
 * apontou numa branch (a `request_approval`), cada uma quando o chat a ganha.
 */
export class AidesService {
  constructor(
    private readonly resume: ResumeToolsService,
    private readonly subagents: SubagentToolsService,
    private readonly approvals?: ApprovalRequestService,
  ) {}

  execute(chat: Chat, launch: Launch): Result<AppTool[], AppError> {
    const resume = this.resume.execute(chat, launch);
    if (!resume.ok) return resume;
    const helpers = this.subagents.execute(chat, launch);
    if (!helpers.ok) return helpers;
    const own = [resume.value, helpers.value].filter((tool) => tool !== null);
    return ok([...own, ...(this.approvals?.execute(chat) ?? [])]);
  }
}
