import { parseEnv } from '../../../../shared/kernel/dotenv';
import type { AppError } from '../../../../shared/kernel/error';
import { diskPathIn } from '../../../../shared/kernel/place';
import { relocate } from '../../../../shared/kernel/relocate';
import type { Result } from '../../../../shared/kernel/result';
import { fill } from '../../../../shared/kernel/template';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { RunsRepository } from '../repositories/runs.repository';

/**
 * Copia os arquivos de fora do git (um `.env`) da pasta do projeto para a pasta do sandbox, com as
 * variáveis do sandbox no lugar (`${API_PORT}` vira a porta dele) e as portas de sempre trocadas
 * pelas dele (`localhost:5432`, `REDIS_PORT=6379`): cada sandbox tem os seus, mesmo os das subpastas.
 * Um sandbox na própria pasta do projeto não reescreve os arquivos dela (são os de quem desenvolve):
 * as variáveis que a troca mudou (as que dizem uma porta) vão no ambiente da aplicação, que vale por
 * cima do `.env` (o Nest, o Vite e os scripts leem o ambiente primeiro); as outras ficam só no
 * arquivo de cada app, para um app não receber as do outro. O que não deu para copiar ou ler
 * fica dito na saída, sem parar a subida.
 */
/** As variáveis que a troca mudou: as de `placed` com valor diferente do de `before`. */
function changed(
  before: Readonly<Record<string, string>>,
  placed: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(placed).filter(([name, value]) => before[name] !== value),
  );
}

export class CopyService {
  constructor(
    private readonly disk: DocumentsProvider,
    private readonly runs: RunsRepository,
  ) {}

  /** Copia (ou, na pasta do projeto, lê) os arquivos; devolve as variáveis que vão no ambiente. */
  execute(
    record: SandboxRecord,
    files: readonly string[],
    vars: Readonly<Record<string, string>>,
    moves: Readonly<Record<number, number>>,
  ): Record<string, string> {
    const inPlace = record.path === record.project;
    const env: Record<string, string> = {};
    for (const file of files) {
      const text = this.disk.readText(diskPathIn(record.project, file));
      const placed = text.ok ? relocate(fill(text.value, vars), moves) : '';
      if (inPlace && text.ok) Object.assign(env, changed(parseEnv(text.value), parseEnv(placed)));
      const written =
        inPlace || !text.ok ? text : this.disk.writeText(diskPathIn(record.path, file), placed);
      this.runs.append(record.id, this.said(file, inPlace, written));
    }
    return env;
  }

  /** O que a saída diz de um arquivo. */
  private said(file: string, inPlace: boolean, done: Result<unknown, AppError>): string {
    if (!done.ok) return `▸ ${file} não copiado: ${done.error.message}\n`;
    return inPlace ? `▸ ${file} no ambiente\n` : `▸ ${file} copiado\n`;
  }
}
