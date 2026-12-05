import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** O `.gitignore` da raiz da pasta de configuração. */
const FILE = '.gitignore';
/**
 * Os padrões que deixam fora do git o que cresce rápido e só vale nesta máquina: a saída dos
 * comandos dos chats e a das execuções de testes, as cópias `.bak`, o contexto ao vivo, o lock e a
 * quarentena. Cada um com a linha que o explica.
 */
const PATTERNS: readonly (readonly [string, string])[] = [
  ['chats/*/outputs/', '# Verbo ADE: a saída dos comandos dos chats fica só nesta máquina'],
  ['tests/*/output.log', '# Verbo ADE: a saída das execuções de testes fica só nesta máquina'],
  ['tests/*/output.ansi', '# Verbo ADE: a mesma saída com as cores, também só nesta máquina'],
  [
    '*.bak',
    '# Verbo ADE: as cópias de segurança dos arquivos (a última gravação boa) ficam só aqui',
  ],
  ['context.json', '# Verbo ADE: o uso da janela de contexto ao vivo de cada chat fica só aqui'],
  ['server.lock', '# Verbo ADE: o lock do processo que usa a pasta (com o PID dele)'],
  ['quarantine/', '# Verbo ADE: os arquivos que não valiam, postos de lado, ficam só aqui'],
];

/**
 * O `.gitignore` de `~/.verbo-ade`: garante que ele ignora a saída dos comandos dos chats e a dos
 * testes, sem tocar no que o usuário já escreveu nele.
 */
export class IgnoreRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  /** Acrescenta os padrões que faltam; `true` quando precisou mudar o arquivo. */
  ensure(): Result<boolean, AppError> {
    const current = this.documents.readText(FILE);
    if (!current.ok && current.error.code !== 'not-found') return current;
    const text = current.ok ? current.value : '';
    const lines = text.split(/\r?\n/).map((line) => line.trim());
    const missing = PATTERNS.filter(([pattern]) => !lines.includes(pattern));
    if (missing.length === 0) return ok(false);
    const separator = text === '' || text.endsWith('\n') ? '' : '\n';
    const gap = text === '' ? '' : '\n';
    const blocks = missing.map(([pattern, note]) => `${note}\n${pattern}\n`).join('\n');
    const written = this.documents.appendText(FILE, `${separator}${gap}${blocks}`);
    return written.ok ? ok(true) : written;
  }
}
