import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type {
  Chat,
  ChatEvent,
  ImageInput,
  MediaType,
  TurnEvent,
  TurnImage,
} from '../../../../shared/schemas/chat.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { IgnoreRepository } from '../repositories/ignore.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { PicturesService } from './pictures.service';

/**
 * O que entra no histórico: a mensagem da pessoa, a retomada de um turno interrompido, um evento
 * do provedor, a sessão do provedor (assim que ele a conhece) ou o fim do turno.
 */
export type Entry =
  | {
      readonly kind: 'user';
      readonly text: string;
      readonly images: readonly ImageInput[];
      /** Mandada no meio do turno que já roda (não abre um turno). */
      readonly steered?: boolean;
    }
  | { readonly kind: 'resume' }
  | { readonly kind: 'session'; readonly session: string }
  | { readonly kind: 'event'; readonly event: TurnEvent }
  | { readonly kind: 'end'; readonly ok: boolean; readonly session: string | undefined };

/** Como o chat ficou depois de gravar, e as imagens da pessoa (já no disco) para o provedor. */
export interface Recorded {
  readonly chat: Chat;
  readonly images: readonly TurnImage[];
}

/** O tamanho máximo do título que nasce da primeira mensagem. */
const TITLE_LIMIT = 60;

const EXTENSIONS: Readonly<Record<MediaType, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

/** O título de um chat: a primeira linha da primeira mensagem (ou "Imagem", quando só há imagens). */
function titleOf(text: string): string {
  const line = text.trim().split('\n')[0]?.trim() ?? '';
  if (line === '') return 'Imagem';
  return line.length > TITLE_LIMIT ? `${line.slice(0, TITLE_LIMIT)}…` : line;
}

/** O nome de arquivo de uma chamada (o id do provedor pode ter qualquer caractere). */
function fileNameOf(call: string): string {
  return call.replace(/[^A-Za-z0-9._-]/g, '_');
}

/**
 * Grava no histórico de um chat, do mesmo jeito para qualquer provedor: a hora em cada evento, as
 * imagens em `attachments/`, a saída inteira dos comandos em `outputs/` (fora do git, garantido pelo
 * `.gitignore`), as imagens do disco que uma resposta mostra em `attachments/`, o título na primeira
 * mensagem, a sessão do provedor (no `chat.md`, assim que o provedor a conhece, e no fim do turno) e o
 * uso da janela de contexto (no `context.json`, a cada vez que o provedor o diz). A
 * hora da mensagem da pessoa e a do fim do turno ficam no `lastAt`, que ordena a barra.
 */
export class RecordService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly ignore: IgnoreRepository,
    private readonly clock: ClockProvider,
    private readonly pictures: PicturesService,
  ) {}

  execute(chat: Chat, entry: Entry): Result<Recorded, AppError> {
    const at = this.clock.now();
    if (!at.ok) return at;
    if (entry.kind === 'user') return this.user(chat, entry, at.value);
    if (entry.kind === 'end') return this.end(chat, entry, at.value);
    if (entry.kind === 'session') return this.session(chat, entry.session);
    if (entry.kind === 'resume') {
      const resumed = this.transcripts.append(chat.id, { type: 'resume', at: at.value });
      return resumed.ok ? ok({ chat, images: [] }) : resumed;
    }
    const event = this.persisted(chat.id, entry.event, at.value);
    if (!event.ok) return event;
    const appended = this.transcripts.append(chat.id, event.value);
    if (!appended.ok) return appended;
    if (event.value.type === 'usage') return this.context(chat, event.value);
    return ok({ chat, images: [] });
  }

  /**
   * O uso da janela de contexto vai também para o `context.json` do chat (a seção lateral lê o chat
   * com ele), sem regravar o `chat.md` a cada leitura. Uma leitura do meio do turno, que só tem o
   * total, fica com o tamanho da janela da leitura anterior.
   */
  private context(
    chat: Chat,
    { type: _type, ...context }: Extract<ChatEvent, { type: 'usage' }>,
  ): Result<Recorded, AppError> {
    const current = this.transcripts.read(chat.id);
    if (!current.ok) return current;
    const limit = context.limit ?? (context.live ? current.value.context?.limit : undefined);
    const next = limit === undefined ? context : { ...context, limit };
    const saved = this.transcripts.saveContext(chat.id, next);
    return saved.ok ? ok({ chat: { ...current.value, context: next }, images: [] }) : saved;
  }

  private user(
    chat: Chat,
    entry: Extract<Entry, { kind: 'user' }>,
    at: string,
  ): Result<Recorded, AppError> {
    const ignored = this.ignore.ensure();
    if (!ignored.ok) return ignored;
    const saved: TurnImage[] = [];
    const paths: string[] = [];
    for (const image of entry.images) {
      const name = this.fileName(EXTENSIONS[image.mediaType]);
      if (!name.ok) return name;
      const written = this.transcripts.saveImage(chat.id, name.value, image.data);
      if (!written.ok) return written;
      saved.push({ path: written.value.absolute, mediaType: image.mediaType, data: image.data });
      paths.push(written.value.path);
    }
    const appended = this.transcripts.append(chat.id, {
      type: 'user',
      at,
      text: entry.text,
      images: paths,
      ...(entry.steered === true ? { steered: true as const } : {}),
    });
    if (!appended.ok) return appended;
    // Uma mensagem nova retoma a tarefa abandonada (ou começa outra depois da concluída) e leva o
    // chat para o topo da barra.
    const touched = this.transcripts.patch(chat.id, (current) => {
      const { abandonedAt: _abandoned, concludedAt: _concluded, ...rest } = current;
      const title = current.title === '' ? titleOf(entry.text) : current.title;
      return { ...rest, title, lastAt: at };
    });
    return touched.ok ? ok({ chat: touched.value, images: saved }) : touched;
  }

  /** Grava a sessão no `chat.md` (nada a fazer quando é a mesma). */
  private session(chat: Chat, session: string): Result<Recorded, AppError> {
    if (session === chat.session) return ok({ chat, images: [] });
    const saved = this.transcripts.patch(chat.id, (current) => ({ ...current, session }));
    return saved.ok ? ok({ chat: saved.value, images: [] }) : saved;
  }

  private end(
    chat: Chat,
    entry: Extract<Entry, { kind: 'end' }>,
    at: string,
  ): Result<Recorded, AppError> {
    const appended = this.transcripts.append(chat.id, { type: 'end', at, ok: entry.ok });
    if (!appended.ok) return appended;
    const { session } = entry;
    const ended = this.transcripts.patch(chat.id, (current) => ({
      ...current,
      ...(session === undefined ? {} : { session }),
      lastAt: at,
    }));
    return ended.ok ? ok({ chat: ended.value, images: [] }) : ended;
  }

  /** O evento do provedor como ele fica no histórico: a saída e as imagens viram arquivos. */
  private persisted(id: string, event: TurnEvent, at: string): Result<ChatEvent, AppError> {
    if (event.type === 'image') return this.image(id, event, at);
    if (event.type === 'partial')
      return fail({ code: 'not-recorded', message: 'O texto que está chegando não é gravado.' });
    if (event.type === 'text') {
      const text = this.pictures.execute(id, event.text);
      return text.ok ? ok({ type: 'text', text: text.value, at }) : text;
    }
    if (event.type !== 'result') return ok({ ...event, at });
    const { output, ...result } = event;
    if (output === '') return ok({ ...result, at });
    const name = this.fileName('log', fileNameOf(event.call));
    if (!name.ok) return name;
    const written = this.transcripts.saveOutput(id, name.value, output);
    return written.ok ? ok({ ...result, at, output: written.value }) : written;
  }

  /** Uma imagem do provedor, gravada em `attachments/`. */
  private image(
    id: string,
    event: Extract<TurnEvent, { type: 'image' }>,
    at: string,
  ): Result<ChatEvent, AppError> {
    const name = this.fileName(EXTENSIONS[event.mediaType]);
    if (!name.ok) return name;
    const written = this.transcripts.saveImage(id, name.value, event.data);
    return written.ok ? ok({ type: 'image', at, path: written.value.path }) : written;
  }

  /** Um nome de arquivo que não se repete: o sufixo aleatório (e o nome dado), com a extensão. */
  private fileName(extension: string, base?: string): Result<string, AppError> {
    const token = this.clock.token();
    if (!token.ok) return token;
    const stem = base === undefined ? token.value : `${token.value}-${base}`;
    return ok(`${stem}.${extension}`);
  }
}
