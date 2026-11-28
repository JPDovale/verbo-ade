import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { ViewService } from './view.service';

/** Um sandbox como está agora e o que a aplicação dele escreveu desde que o servidor subiu. */
export interface Look {
  readonly sandbox: Sandbox;
  readonly log: string;
}

/**
 * O sandbox de uma pasta (a cópia de uma tarefa, um sandbox), pelo caminho dela: como ele está agora
 * e a saída da aplicação. `null` quando a pasta não é de sandbox nenhum (ou os registros não se
 * leem).
 */
export class LookService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
    private readonly view: ViewService,
  ) {}

  execute(path: string): Look | null {
    const all = this.records.all();
    const record = all.ok ? all.value.find((candidate) => candidate.path === path) : undefined;
    if (record === undefined) return null;
    return { sandbox: this.view.execute(record), log: this.runs.log(record.id) };
  }
}
