import type { CommandLane } from '../../../../shared/schemas/command.schema';
import type { LanesRepository } from '../repositories/lanes.repository';

/** O que roda e o que espera na fila de comandos de um projeto agora. */
export class StateService {
  constructor(private readonly lanes: LanesRepository) {}

  execute(project: string): CommandLane {
    return this.lanes.view(project);
  }
}
