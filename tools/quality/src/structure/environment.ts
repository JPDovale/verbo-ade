import { at, problem, type Problem } from '../shared/problem.js';
import type { SourceFile } from '../shared/source.js';
import { memberReads } from './references.js';

const ENV = new Set(['process.env']);

/** IMAGO-S010: `process.env` só no arquivo de configuração (`envFile`), que o valida com zod. */
export function environmentProblems(source: SourceFile, envFile: string): Problem[] {
  if (source.path === envFile) return [];
  return memberReads(source, ENV).map((read) =>
    problem(
      'IMAGO-S010',
      at(source.path, read.line),
      'process.env lido fora da configuração.',
      `Declare a variável (com schema zod) em ${envFile} e use o valor validado.`,
    ),
  );
}
