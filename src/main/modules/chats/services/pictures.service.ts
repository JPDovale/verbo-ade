import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

/** Uma imagem do Markdown que aponta para um arquivo do disco (caminho absoluto, `file://` opcional). */
const LOCAL_IMAGE = /!\[([^\]]*)\]\((?:file:\/\/)?(\/[^)\s]+\.(png|jpe?g|gif|webp))\)/gi;

/**
 * As imagens do disco que uma resposta mostra em Markdown (`![…](/tmp/…/imagem.png)`) viram imagens
 * do chat: cada uma é copiada para `attachments/` e o link passa a apontar para a cópia, que a tela
 * sabe ler e que não some com o arquivo de origem. Uma imagem que não dá para ler fica como estava.
 */
export class PicturesService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly disk: DocumentsProvider,
    private readonly clock: ClockProvider,
  ) {}

  execute(id: string, text: string): Result<string, AppError> {
    return ok(
      text.replace(LOCAL_IMAGE, (link: string, alt: string, path: string, extension: string) => {
        const copied = this.copy(id, path, extension.toLowerCase());
        return copied === undefined ? link : `![${alt}](${copied})`;
      }),
    );
  }

  /** Copia o arquivo para `attachments/` e devolve o caminho dele no chat (nenhum, se não deu). */
  private copy(id: string, path: string, extension: string): string | undefined {
    const data = this.disk.readBytes(path.slice(1));
    const token = this.clock.token();
    if (!data.ok || !token.ok) return undefined;
    const name = `${token.value}.${extension === 'jpeg' ? 'jpg' : extension}`;
    const saved = this.transcripts.saveImage(id, name, data.value);
    return saved.ok ? saved.value.path : undefined;
  }
}
