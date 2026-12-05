import { chatsEvents } from '../../../../shared/contracts/chats.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { chatIdSchema } from '../../../../shared/schemas/chat.schema';
import { specVersionSchema, type SpecVersion } from '../../../../shared/schemas/spec.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** A pasta dos chats, na pasta de configuração (`~/.verbo-ade`). */
const FOLDER = 'chats';
/** Na pasta do chat raiz da execução: a versão atual da spec, no caminho que não muda. */
const CURRENT = 'spec.md';
/** Na pasta do chat raiz: cada versão (`spec/<n>.md`) e o registro delas. */
const VERSIONS = 'spec';
/** O registro das versões, uma por linha, só de acréscimo. */
const LOG = `${VERSIONS}/versions.jsonl`;

function checkId(id: string): Result<string, AppError> {
  const name = chatIdSchema.safeParse(id);
  return name.success
    ? ok(name.data)
    : fail({ code: 'invalid-chat-id', message: describeIssues(name.error) });
}

/** Uma linha do registro, validada. */
function parseLine(line: string, index: number): Result<SpecVersion, AppError> {
  const where = `${LOG}, linha ${String(index + 1)}`;
  try {
    const entry = specVersionSchema.safeParse(JSON.parse(line));
    if (entry.success) return ok(entry.data);
    return fail({ code: 'invalid-spec', message: `${where}: ${describeIssues(entry.error)}` });
  } catch {
    return fail({ code: 'invalid-spec', message: `${where}: não é JSON.` });
  }
}

/**
 * A spec de uma execução, na pasta do chat raiz dela (`chats/<raiz>/`): a versão atual em `spec.md`,
 * num caminho que não muda, cada versão em `spec/<n>.md` e o registro delas (quando, quem e o que
 * mudou) em `spec/versions.jsonl`. Versionada com o chat, sobrevive a um reboot.
 */
export class SpecsRepository {
  /** Com o transporte, cada versão nova é avisada aos clientes (`chats:specified`). */
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly transport?: TransportProvider,
  ) {}

  /** As versões gravadas, da primeira à última (nenhuma: a execução ainda não tem spec). */
  versions(root: string): Result<SpecVersion[], AppError> {
    const name = checkId(root);
    if (!name.ok) return name;
    const text = this.documents.readText(`${FOLDER}/${root}/${LOG}`);
    if (!text.ok) return text.error.code === 'not-found' ? ok([]) : text;
    const versions: SpecVersion[] = [];
    for (const [index, line] of text.value.split('\n').entries()) {
      if (line.trim() === '') continue;
      const entry = parseLine(line, index);
      if (!entry.ok) return entry;
      versions.push(entry.value);
    }
    return ok(versions);
  }

  /** O texto de uma versão. */
  text(root: string, version: number): Result<string, AppError> {
    const name = checkId(root);
    if (!name.ok) return name;
    return this.documents.readText(`${FOLDER}/${root}/${VERSIONS}/${String(version)}.md`);
  }

  /** O caminho absoluto da versão atual: o que os agentes leem. */
  path(root: string): Result<string, AppError> {
    const name = checkId(root);
    if (!name.ok) return name;
    const folder = this.documents.prepare(`${FOLDER}/${root}`);
    return folder.ok ? ok(`${folder.value}/${CURRENT}`) : folder;
  }

  /** Grava uma versão nova (o arquivo dela, a atual e a linha do registro): o caminho da atual. */
  save(root: string, text: string, entry: SpecVersion): Result<string, AppError> {
    const name = checkId(root);
    if (!name.ok) return name;
    const folder = `${FOLDER}/${root}`;
    const steps = [
      () => this.documents.writeText(`${folder}/${VERSIONS}/${String(entry.version)}.md`, text),
      () => this.documents.writeText(`${folder}/${CURRENT}`, text),
      () => this.documents.appendText(`${folder}/${LOG}`, `${JSON.stringify(entry)}\n`),
    ];
    for (const step of steps) {
      const done = step();
      if (!done.ok) return done;
    }
    this.transport?.publish(chatsEvents.specified, { id: root });
    return this.path(root);
  }
}
