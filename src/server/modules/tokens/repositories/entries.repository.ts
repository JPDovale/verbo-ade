import { tokensEvents } from '../../../../shared/contracts/tokens.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { tokensEntrySchema, type TokensEntry } from '../../../../shared/schemas/tokens.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Onde o uso fica na pasta privada: um arquivo por mês, uma linha por turno. */
const FOLDER = 'usage/tokens';

/** O arquivo do mês (`AAAA-MM`). */
function pathOf(month: string): string {
  return `${FOLDER}/${month}.jsonl`;
}

/**
 * O uso de tokens desta máquina, na pasta privada (`usage/tokens/AAAA-MM.jsonl`): cada turno é uma
 * linha acrescentada ao mês dele. Uma linha que não vale (cortada por uma queda, de outra versão) é
 * pulada na leitura, sem estragar o resto. Com o transporte, cada gravação avisa os clientes.
 */
export class EntriesRepository {
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly transport?: TransportProvider,
  ) {}

  append(entry: TokensEntry): Result<string, AppError> {
    const saved = this.documents.appendLine(pathOf(entry.at.slice(0, 7)), JSON.stringify(entry));
    if (saved.ok) this.transport?.publish(tokensEvents.changed, {});
    return saved;
  }

  /** Os turnos gravados nos meses dados (`AAAA-MM`), na ordem em que foram gravados. */
  read(months: readonly string[]): Result<TokensEntry[], AppError> {
    const entries: TokensEntry[] = [];
    for (const month of months) {
      const text = this.documents.readText(pathOf(month));
      if (!text.ok) {
        if (text.error.code === 'not-found') continue;
        return text;
      }
      for (const line of text.value.split('\n')) entries.push(...parsed(line));
    }
    return ok(entries);
  }
}

/** A linha como um turno (nenhum, se ela não vale). */
function parsed(line: string): TokensEntry[] {
  if (line.trim() === '') return [];
  try {
    const entry = tokensEntrySchema.safeParse(JSON.parse(line));
    return entry.success ? [entry.data] : [];
  } catch {
    return [];
  }
}
