import { diskPathIn } from '../../../../shared/kernel/place';
import { relocate } from '../../../../shared/kernel/relocate';
import { fill } from '../../../../shared/kernel/template';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { RunsRepository } from '../repositories/runs.repository';

/**
 * Copia os arquivos de fora do git (um `.env`) da pasta do projeto para a cópia do sandbox, com as
 * variáveis do sandbox no lugar (`${API_PORT}` vira a porta dele) e as portas de sempre trocadas
 * pelas dele (`localhost:5432`, `REDIS_PORT=6379`): cada sandbox tem os seus, mesmo os das subpastas. O que não deu para copiar fica dito na saída, sem parar a subida.
 */
export class CopyService {
  constructor(
    private readonly disk: DocumentsProvider,
    private readonly runs: RunsRepository,
  ) {}

  execute(
    record: SandboxRecord,
    files: readonly string[],
    vars: Readonly<Record<string, string>>,
    moves: Readonly<Record<number, number>>,
  ): void {
    for (const file of files) {
      const text = this.disk.readText(diskPathIn(record.project, file));
      const written = text.ok
        ? this.disk.writeText(
            diskPathIn(record.path, file),
            relocate(fill(text.value, vars), moves),
          )
        : text;
      this.runs.append(
        record.id,
        written.ok ? `▸ ${file} copiado\n` : `▸ ${file} não copiado: ${written.error.message}\n`,
      );
    }
  }
}
