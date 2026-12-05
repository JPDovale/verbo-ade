import { chatsEvents } from '../../../../shared/contracts/chats.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  chatEventSchema,
  chatFrontmatterSchema,
  chatIdSchema,
  type Chat,
  type ChatEvent,
} from '../../../../shared/schemas/chat.schema';
import type { Finding } from '../../../../shared/schemas/settings.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** A pasta dos chats, na pasta de configuração (`~/.verbo-ade`): uma pasta por chat. */
const FOLDER = 'chats';
/** Na pasta de um chat: o título, o provedor, o modelo e a sessão (frontmatter). */
const FILE = 'chat.md';
/** Na pasta de um chat: o histórico, um evento por linha, só de acréscimo. */
const MESSAGES = 'messages.jsonl';
/** As imagens do chat (versionadas com ele). */
const ATTACHMENTS = 'attachments';
/** A saída inteira de cada comando (só local: o `.gitignore` da raiz ignora). */
const OUTPUTS = 'outputs';

export interface Archive {
  readonly chats: readonly Chat[];
  /** As entradas da pasta que não são um chat válido. */
  readonly invalid: readonly Finding[];
}

function folderOf(id: string): string {
  return `${FOLDER}/${id}`;
}

function checkId(id: string): Result<string, AppError> {
  const name = chatIdSchema.safeParse(id);
  return name.success
    ? ok(name.data)
    : fail({ code: 'invalid-chat-id', message: describeIssues(name.error) });
}

/** Uma linha do histórico, validada; a que não vale vira um erro no lugar dela (nada some calado). */
function parseLine(line: string, index: number, at: string): ChatEvent {
  try {
    const event = chatEventSchema.safeParse(JSON.parse(line));
    if (event.success) return event.data;
    return {
      type: 'error',
      at,
      message: `${MESSAGES}, linha ${index + 1}: ${describeIssues(event.error)}`,
    };
  } catch {
    return { type: 'error', at, message: `${MESSAGES}, linha ${index + 1}: não é JSON.` };
  }
}

/** Quando o chat teve a última mensagem (um chat de antes, sem ela, quando nasceu). */
function activeAt(chat: Chat): string {
  return chat.lastAt ?? chat.createdAt;
}

/** Quem chamou o chat: quem chamou o subagente, ou quem delegou a tarefa (nenhum: a pessoa). */
function callerOf(chat: Chat): string | undefined {
  return chat.subagent?.caller ?? chat.parent;
}

/**
 * Os chats como pastas `chats/<id>/`: o `chat.md`, o `messages.jsonl` (só de acréscimo), as imagens
 * em `attachments/` e a saída dos comandos em `outputs/`.
 */
export class TranscriptsRepository {
  /** Com o transporte, o que muda é avisado aos clientes (`chats:changed`, `chats:recorded`). */
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly transport?: TransportProvider,
  ) {}

  read(id: string): Result<Chat, AppError> {
    const name = checkId(id);
    if (!name.ok) return name;
    const path = `${folderOf(id)}/${FILE}`;
    const document = this.documents.readMarkdown(path);
    if (!document.ok) return document;
    const frontmatter = chatFrontmatterSchema.safeParse(document.value.data);
    if (!frontmatter.success)
      return fail({
        code: 'invalid-chat',
        message: `${path}: ${describeIssues(frontmatter.error)}`,
      });
    return ok({ ...frontmatter.data, id });
  }

  /** Os chats, da última mensagem mais nova para a mais antiga. */
  list(): Result<Archive, AppError> {
    const entries = this.documents.list(FOLDER);
    if (!entries.ok) return entries;
    const results = entries.value.map((entry) =>
      entry.kind === 'folder'
        ? this.read(entry.name)
        : fail({
            code: 'stray',
            message: `${FOLDER}/${entry.name}: só pastas de chat moram aqui.`,
          }),
    );
    const chats = results.flatMap((result) => (result.ok ? [result.value] : []));
    return ok({
      chats: chats.toSorted((a, b) => activeAt(b).localeCompare(activeAt(a))),
      invalid: results.flatMap((result) =>
        result.ok
          ? []
          : [{ scope: 'config' as const, path: FOLDER, message: result.error.message }],
      ),
    });
  }

  /** Grava o `chat.md` (criando o chat, com as pastas de imagens e de saídas). */
  save(chat: Chat): Result<Chat, AppError> {
    const { id, ...frontmatter } = chat;
    const name = checkId(id);
    if (!name.ok) return name;
    const written = this.documents.writeMarkdown(`${folderOf(id)}/${FILE}`, {
      data: frontmatter,
      body: '',
    });
    if (!written.ok) return written;
    const prepared = [ATTACHMENTS, OUTPUTS]
      .map((folder) => this.documents.prepare(`${folderOf(id)}/${folder}`))
      .find((result) => !result.ok);
    if (prepared && !prepared.ok) return prepared;
    this.transport?.publish(chatsEvents.changed, { id }, id);
    return ok(chat);
  }

  /**
   * Muda o `chat.md` a partir do que está no disco agora (não de uma cópia velha, que desfaria o que
   * outro gravou no meio de um turno: a branch renomeada, o arquivamento).
   */
  patch(id: string, change: (chat: Chat) => Chat): Result<Chat, AppError> {
    const current = this.read(id);
    return current.ok ? this.save(change(current.value)) : current;
  }

  /** O chat e todos os que ele delegou, em qualquer nível (ele primeiro). */
  family(id: string): Result<Chat[], AppError> {
    const root = this.read(id);
    if (!root.ok) return root;
    const listed = this.list();
    if (!listed.ok) return listed;
    const family = [root.value];
    for (let index = 0; index < family.length; index += 1) {
      const parent = family[index]?.id;
      family.push(
        ...listed.value.chats.filter(
          (chat) => chat.parent === parent && !family.some((one) => one.id === chat.id),
        ),
      );
    }
    return ok(family);
  }

  /**
   * A raiz da execução do chat: sobe por quem o chamou (o subagente, por quem o chamou; o agente
   * delegado, por quem delegou) enquanto quem chamou é um agente. Para no agente que recebeu a tarefa
   * da pessoa (ou de uma sala, ou de ninguém), que é a raiz dele e de todos os que ele chamou.
   */
  root(id: string): Result<Chat, AppError> {
    const first = this.read(id);
    if (!first.ok) return first;
    const seen = new Set([id]);
    let current = first.value;
    for (let up = callerOf(current); up !== undefined && !seen.has(up); up = callerOf(current)) {
      const above = this.read(up);
      if (!above.ok || above.value.subject?.kind !== 'agent') break;
      seen.add(up);
      current = above.value;
    }
    return ok(current);
  }

  /** Acrescenta um evento ao fim do histórico. */
  append(id: string, event: ChatEvent): Result<ChatEvent, AppError> {
    const written = this.documents.appendText(
      `${folderOf(id)}/${MESSAGES}`,
      `${JSON.stringify(event)}\n`,
    );
    if (!written.ok) return written;
    this.transport?.publish(chatsEvents.recorded, { id }, id);
    return ok(event);
  }

  /** O histórico inteiro, na ordem (sem arquivo, nenhum evento). */
  events(chat: Chat): Result<ChatEvent[], AppError> {
    const text = this.documents.readText(`${folderOf(chat.id)}/${MESSAGES}`);
    if (!text.ok) return text.error.code === 'not-found' ? ok([]) : text;
    const lines = text.value.split('\n');
    return ok(
      lines.flatMap((line, index) =>
        line.trim() === '' ? [] : [parseLine(line, index, chat.createdAt)],
      ),
    );
  }

  /** Grava uma imagem em `attachments/`: o caminho no chat e o absoluto (o Codex lê do disco). */
  saveImage(
    id: string,
    name: string,
    data: string,
  ): Result<{ path: string; absolute: string }, AppError> {
    const folder = this.documents.prepare(`${folderOf(id)}/${ATTACHMENTS}`);
    if (!folder.ok) return folder;
    const path = `${ATTACHMENTS}/${name}`;
    const written = this.documents.writeBytes(`${folderOf(id)}/${path}`, data);
    return written.ok ? ok({ path, absolute: `${folder.value}/${name}` }) : written;
  }

  /** Grava a saída inteira de um comando em `outputs/` (fora do git): o caminho no chat. */
  saveOutput(id: string, name: string, text: string): Result<string, AppError> {
    const path = `${OUTPUTS}/${name}`;
    const written = this.documents.writeText(`${folderOf(id)}/${path}`, text);
    return written.ok ? ok(path) : written;
  }

  readText(id: string, path: string): Result<string, AppError> {
    return this.documents.readText(`${folderOf(id)}/${path}`);
  }

  readBytes(id: string, path: string): Result<string, AppError> {
    return this.documents.readBytes(`${folderOf(id)}/${path}`);
  }

  remove(id: string): Result<string, AppError> {
    const current = this.read(id);
    if (!current.ok) return current;
    const removed = this.documents.remove(folderOf(id));
    if (!removed.ok) return removed;
    this.transport?.publish(chatsEvents.changed, { id }, id);
    return ok(id);
  }
}
