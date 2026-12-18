import { chatsEvents } from '../../../../shared/contracts/chats.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  chatEventSchema,
  chatFileStored,
  chatIdSchema,
  contextFileStored,
  opensTurn,
  type Chat,
  type ChatContext,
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
/**
 * Na pasta de um chat: o uso da janela de contexto ao vivo, regravado a cada leitura do provedor
 * (fora do `chat.md`, que só muda quando o chat muda).
 */
const CONTEXT = 'context.json';
/** Quanto do fim do histórico se lê de cada vez atrás do último turno (cresce até achá-lo). */
const TAIL_BYTES = 64 * 1024;
/** O começo de uma linha cortada (o processo caiu no meio dela): o tipo do evento e a hora. */
const CUT_TYPE = /^\{"type":"([a-z-]+)"/;
const CUT_AT = /"at":"([^"]+)"/;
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

/**
 * Uma linha cortada no meio (o processo caiu enquanto a gravava). O fim de turno cortado ainda é o
 * fim do turno (sem sucesso): senão o turno, que acabou, seria retomado de novo a cada subida. Outro
 * evento cortado vira um erro no lugar dele.
 */
function cutLine(line: string, where: string, at: string): ChatEvent {
  const type = CUT_TYPE.exec(line)?.[1];
  const when = CUT_AT.exec(line)?.[1] ?? at;
  if (type === 'end') return { type: 'end', at: when, ok: false };
  const what = type === undefined ? '' : ` (um evento ${type} cortado)`;
  return { type: 'error', at: when, message: `${MESSAGES}, ${where}: não é JSON${what}.` };
}

/** Uma linha do histórico, validada; a que não vale vira um erro no lugar dela (nada some calado). */
function parseLine(line: string, where: string, at: string): ChatEvent {
  try {
    const event = chatEventSchema.safeParse(JSON.parse(line));
    if (event.success) return event.data;
    return { type: 'error', at, message: `${MESSAGES}, ${where}: ${describeIssues(event.error)}` };
  } catch {
    return cutLine(line, where, at);
  }
}

/** Os eventos de um pedaço do histórico (`whole`: desde a primeira linha, com o número de cada uma). */
function parseText(text: string, whole: boolean, at: string): ChatEvent[] {
  return text
    .split('\n')
    .flatMap((line, index) =>
      line.trim() === ''
        ? []
        : [parseLine(line, whole ? `linha ${String(index + 1)}` : 'perto do fim', at)],
    );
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

  /**
   * O chat: o `chat.md` (migrado; quando ele não vale, a cópia `chat.md.bak`) e o contexto ao vivo do
   * `context.json` (o de um chat de antes dele fica no `chat.md`).
   */
  read(id: string): Result<Chat, AppError> {
    const name = checkId(id);
    if (!name.ok) return name;
    const file = chatFileStored.load(
      (path) => {
        const document = this.documents.readMarkdown(path);
        return document.ok ? ok(document.value.data) : document;
      },
      `${folderOf(id)}/${FILE}`,
      'invalid-chat',
      true,
    );
    if (!file.ok) return file;
    const { version: _version, ...frontmatter } = file.value;
    const context = this.context(id) ?? frontmatter.context;
    return ok({ ...frontmatter, ...(context === undefined ? {} : { context }), id });
  }

  /** O contexto ao vivo do chat (nenhum sem o `context.json`, ou com um que não vale: é só a vista). */
  private context(id: string): ChatContext | undefined {
    const data = this.documents.readData(`${folderOf(id)}/${CONTEXT}`);
    const file = data.ok ? contextFileStored.safeParse(data.value) : undefined;
    return file?.success === true ? file.data.context : undefined;
  }

  /** Grava o contexto ao vivo no `context.json`, sem tocar no `chat.md`. */
  saveContext(id: string, context: ChatContext): Result<ChatContext, AppError> {
    const name = checkId(id);
    if (!name.ok) return name;
    const written = this.documents.writeData(`${folderOf(id)}/${CONTEXT}`, {
      version: contextFileStored.version,
      context,
    });
    if (!written.ok) return written;
    this.transport?.publish(chatsEvents.recorded, { id }, id);
    return ok(context);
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

  /**
   * Grava o `chat.md` (e a cópia `chat.md.bak`), criando o chat, com as pastas de imagens e de saídas.
   * O contexto vai para o `context.json`.
   */
  save(chat: Chat): Result<Chat, AppError> {
    const { id, context, ...frontmatter } = chat;
    const name = checkId(id);
    if (!name.ok) return name;
    const written = this.documents.writeMarkdown(
      `${folderOf(id)}/${FILE}`,
      { data: { version: chatFileStored.version, ...frontmatter }, body: '' },
      true,
    );
    if (!written.ok) return written;
    const live = context === undefined ? undefined : this.saveContext(id, context);
    if (live?.ok === false) return live;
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
   * Os subagentes chamados pelos chats dados, em qualquer nível (os de um subagente também), sem os
   * dados. Eles ficam fora da `family` (não têm `parent`, só `subagent.caller`), mas trabalham para
   * esses chats: os comandos em background deles param junto.
   */
  subagents(ids: readonly string[]): Result<string[], AppError> {
    const listed = this.list();
    if (!listed.ok) return listed;
    const reached = new Set(ids);
    const found: string[] = [];
    const queue = [...ids];
    for (let caller = queue.shift(); caller !== undefined; caller = queue.shift()) {
      for (const chat of listed.value.chats) {
        if (chat.subagent?.caller !== caller || reached.has(chat.id)) continue;
        reached.add(chat.id);
        found.push(chat.id);
        queue.push(chat.id);
      }
    }
    return ok(found);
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

  /** Acrescenta um evento ao fim do histórico (uma última linha cortada é fechada antes). */
  append(id: string, event: ChatEvent): Result<ChatEvent, AppError> {
    const written = this.documents.appendLine(`${folderOf(id)}/${MESSAGES}`, JSON.stringify(event));
    if (!written.ok) return written;
    this.transport?.publish(chatsEvents.recorded, { id }, id);
    return ok(event);
  }

  /** O histórico inteiro, na ordem (sem arquivo, nenhum evento). */
  events(chat: Chat): Result<ChatEvent[], AppError> {
    const text = this.documents.readText(`${folderOf(chat.id)}/${MESSAGES}`);
    if (!text.ok) return text.error.code === 'not-found' ? ok([]) : text;
    return ok(parseText(text.value, true, chat.createdAt));
  }

  /**
   * O último turno: os eventos da última mensagem da pessoa em diante (sem ela, o histórico todo).
   * Lido só do fim do arquivo, num pedaço que cresce até achar a mensagem: o histórico cresce sem
   * limite, e a retomada e a varredura só precisam do último turno.
   */
  lastTurn(chat: Chat): Result<ChatEvent[], AppError> {
    const path = `${folderOf(chat.id)}/${MESSAGES}`;
    for (let bytes = TAIL_BYTES; ; bytes *= 4) {
      const tail = this.documents.readTail(path, bytes);
      if (!tail.ok) return tail.error.code === 'not-found' ? ok([]) : tail;
      const events = parseText(tail.value.text, tail.value.whole, chat.createdAt);
      const start = events.findLastIndex(opensTurn);
      if (start >= 0) return ok(events.slice(start));
      if (tail.value.whole) return ok(events);
    }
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
