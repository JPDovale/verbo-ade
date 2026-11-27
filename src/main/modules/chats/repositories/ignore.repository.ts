import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** O `.gitignore` da raiz da pasta de configuração. */
const FILE = '.gitignore';
/** O padrão que deixa a saída dos comandos dos chats fora do git (ela só fica nesta máquina). */
const OUTPUTS_PATTERN = 'chats/*/outputs/';
const BLOCK = `# Verbo ADE: a saída dos comandos dos chats fica só nesta máquina\n${OUTPUTS_PATTERN}\n`;

/**
 * O `.gitignore` de `~/.verbo-ade`: garante que ele ignora a saída dos comandos dos chats, sem tocar no
 * que o usuário já escreveu nele.
 */
export class IgnoreRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  /** Acrescenta o padrão quando falta; `true` quando precisou mudar o arquivo. */
  ensure(): Result<boolean, AppError> {
    const current = this.documents.readText(FILE);
    if (!current.ok && current.error.code !== 'not-found') return current;
    const text = current.ok ? current.value : '';
    const lines = text.split(/\r?\n/).map((line) => line.trim());
    if (lines.includes(OUTPUTS_PATTERN)) return ok(false);
    const separator = text === '' || text.endsWith('\n') ? '' : '\n';
    const gap = text === '' ? '' : '\n';
    const written = this.documents.appendText(FILE, `${separator}${gap}${BLOCK}`);
    return written.ok ? ok(true) : written;
  }
}
