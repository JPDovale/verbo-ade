import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { placeOf, type Place } from '../../../../shared/kernel/place';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  agentFileStored,
  scriptFileSchema,
  slugSchema,
  type Agent,
} from '../../../../shared/schemas/agent.schema';
import type { Finding } from '../../../../shared/schemas/settings.schema';
import type {
  DocumentsProvider,
  Entry,
} from '../../../shared/providers/documents/documents.provider';
import type { HomeProvider } from '../../../shared/providers/home/home.provider';

/** A pasta dos agentes, na pasta de configuração (`~/.verbo-ade`) ou na `.verbo` de um projeto. */
const FOLDER = 'agents';
/** Na pasta de um agente: a configuração (frontmatter) com o prompt de sistema (corpo). */
const FILE = 'agent.md';
/** Na pasta de um agente: as memórias dele (por enquanto, só a pasta). */
const MEMORIES = 'memories';
/** Na pasta de um agente: os scripts dos evals dele. */
const EVALS = 'evals';

/** Um script de eval no disco: o caminho absoluto e o texto dele. */
export interface Script {
  readonly path: string;
  readonly text: string;
}

export interface Library {
  readonly agents: readonly Agent[];
  /** Os arquivos da pasta que não são um agente válido. */
  readonly invalid: readonly Finding[];
}

/** O nome do arquivo, conferido antes de tocar no disco (nada de `../` saindo de `agents/`). */
function checkSlug(slug: string): Result<string, AppError> {
  const name = slugSchema.safeParse(slug);
  return name.success
    ? ok(name.data)
    : fail({ code: 'invalid-slug', message: describeIssues(name.error) });
}

/** O nome de um script, conferido antes de tocar no disco (direto em `evals/`, sem subir de pasta). */
function checkFile(file: string): Result<string, AppError> {
  const name = scriptFileSchema.safeParse(file);
  return name.success
    ? ok(name.data)
    : fail({ code: 'invalid-script', message: `${file}: ${describeIssues(name.error)}` });
}

/** Um lugar com o provider que o lê. */
interface Shelf extends Place {
  readonly documents: DocumentsProvider;
}

/** Onde um problema da listagem aponta: o `agent.md` de uma pasta, ou a entrada que não é uma pasta. */
function findingPath(shelf: Shelf, entry: Entry | undefined): string {
  if (!entry) return `${shelf.shown}${FOLDER}`;
  return entry.kind === 'folder'
    ? `${shelf.shown}${FOLDER}/${entry.name}/${FILE}`
    : `${shelf.shown}${FOLDER}/${entry.name}`;
}

function folderOf(shelf: Shelf, slug: string): string {
  return `${shelf.base}${FOLDER}/${slug}`;
}

function pathOf(shelf: Shelf, slug: string): string {
  return `${folderOf(shelf, slug)}/${FILE}`;
}

/**
 * Os agentes como pastas `agents/<slug>/`: o `agent.md` (frontmatter validado e o prompt de sistema no
 * corpo), a pasta `memories/`, criada junto com o agente, e a `evals/`, com os scripts dos evals. Sem projeto, os da pasta de configuração;
 * com um projeto (o caminho da raiz dele), os da `.verbo` dele, pelo provider com raiz no disco.
 */
export class DefinitionsRepository {
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly disk: DocumentsProvider,
    /** Onde fica a estrutura de um projeto que é uma das pastas de um contexto (sem ele, a dele). */
    private readonly home?: HomeProvider,
  ) {}

  read(slug: string, project?: string): Result<Agent, AppError> {
    const name = checkSlug(slug);
    if (!name.ok) return name;
    const shelf = this.shelfOf(project);
    const document = shelf.documents.readMarkdown(pathOf(shelf, slug));
    if (!document.ok) return document;
    const frontmatter = agentFileStored.safeParse(document.value.data);
    if (!frontmatter.success)
      return fail({
        code: 'invalid-agent',
        message: `${shelf.shown}${FOLDER}/${slug}/${FILE}: ${describeIssues(frontmatter.error)}`,
      });
    const { version: _version, ...data } = frontmatter.data;
    return ok({ ...data, slug, systemPrompt: document.value.body });
  }

  /** A revisão do `agent.md` de cada agente da pasta (o que muda quando o arquivo muda). */
  revisions(project?: string): Result<Record<string, string>, AppError> {
    const shelf = this.shelfOf(project);
    const entries = shelf.documents.list(`${shelf.base}${FOLDER}`);
    if (!entries.ok) return entries;
    const revisions: Record<string, string> = {};
    for (const entry of entries.value.filter((one) => one.kind === 'folder')) {
      const revision = shelf.documents.revision(pathOf(shelf, entry.name));
      if (!revision.ok) return revision;
      if (revision.value !== null) revisions[entry.name] = revision.value;
    }
    return ok(revisions);
  }

  list(project?: string): Result<Library, AppError> {
    const shelf = this.shelfOf(project);
    const entries = shelf.documents.list(`${shelf.base}${FOLDER}`);
    if (!entries.ok) return entries;
    const results = entries.value.map((entry) => {
      if (entry.kind !== 'folder')
        return fail({
          code: 'stray',
          message: `${shelf.shown}${FOLDER}/${entry.name}: a pasta agents só guarda uma pasta por agente.`,
        });
      return this.read(entry.name, project);
    });
    return ok({
      agents: results.flatMap((result) => (result.ok ? [result.value] : [])),
      invalid: results.flatMap((result, index) =>
        result.ok
          ? []
          : [
              {
                scope: shelf.scope,
                path: findingPath(shelf, entries.value[index]),
                message: result.error.message,
              },
            ],
      ),
    });
  }

  /**
   * Grava o `agent.md`. Com a `revision` de quando o agente foi lido, recusa (`stale-agent`) gravar
   * por cima de uma mudança feita depois por outro (outra janela, outro processo, o git): a última
   * escrita não apaga a outra calada.
   */
  write(agent: Agent, project?: string, revision?: string): Result<Agent, AppError> {
    const { slug, systemPrompt, ...frontmatter } = agent;
    const name = checkSlug(slug);
    if (!name.ok) return name;
    const shelf = this.shelfOf(project);
    const path = pathOf(shelf, slug);
    const current = shelf.documents.revision(path);
    if (!current.ok) return current;
    if (revision !== undefined && current.value !== revision)
      return fail({
        code: 'stale-agent',
        message: `${shelf.shown}${FOLDER}/${slug}/${FILE} mudou depois de aberto: abra de novo antes de salvar.`,
      });
    const written = shelf.documents.writeMarkdown(path, {
      data: { version: agentFileStored.version, ...frontmatter },
      body: systemPrompt,
    });
    if (!written.ok) return written;
    const memories = shelf.documents.prepare(`${folderOf(shelf, slug)}/${MEMORIES}`);
    return memories.ok ? ok(agent) : memories;
  }

  /** Os scripts da pasta `evals/` do agente: o nome de cada um e o texto (sem a pasta, nenhum). */
  scripts(slug: string, project?: string): Result<Record<string, string>, AppError> {
    const name = checkSlug(slug);
    if (!name.ok) return name;
    const shelf = this.shelfOf(project);
    const folder = `${folderOf(shelf, slug)}/${EVALS}`;
    const entries = shelf.documents.list(folder);
    if (!entries.ok) return entries.error.code === 'not-found' ? ok({}) : entries;
    const scripts: Record<string, string> = {};
    for (const entry of entries.value.filter((candidate) => candidate.kind === 'file')) {
      const text = shelf.documents.readText(`${folder}/${entry.name}`);
      if (!text.ok) return text;
      scripts[entry.name] = text.value;
    }
    return ok(scripts);
  }

  /** Troca os scripts da pasta `evals/` do agente pelos dados: os que não estão entre eles saem. */
  writeScripts(
    slug: string,
    scripts: Readonly<Record<string, string>>,
    project?: string,
  ): Result<string[], AppError> {
    const current = this.scripts(slug, project);
    if (!current.ok) return current;
    const files = Object.keys(scripts).map(checkFile);
    const wrong = files.find((file) => !file.ok);
    if (wrong && !wrong.ok) return wrong;
    const shelf = this.shelfOf(project);
    const folder = `${folderOf(shelf, slug)}/${EVALS}`;
    for (const gone of Object.keys(current.value).filter((file) => !(file in scripts))) {
      const removed = shelf.documents.remove(`${folder}/${gone}`);
      if (!removed.ok) return removed;
    }
    for (const [file, text] of Object.entries(scripts)) {
      const written = shelf.documents.writeText(`${folder}/${file}`, text);
      if (!written.ok) return written;
    }
    return ok(Object.keys(scripts));
  }

  /** Um script da pasta `evals/` do agente, com o caminho absoluto (para rodar) e o texto. */
  script(slug: string, file: string, project?: string): Result<Script, AppError> {
    const name = checkSlug(slug);
    if (!name.ok) return name;
    const checked = checkFile(file);
    if (!checked.ok) return checked;
    const shelf = this.shelfOf(project);
    const folder = `${folderOf(shelf, slug)}/${EVALS}`;
    const text = shelf.documents.readText(`${folder}/${file}`);
    if (!text.ok) return text;
    const absolute = shelf.documents.prepare(folder);
    return absolute.ok ? ok({ path: `${absolute.value}/${file}`, text: text.value }) : absolute;
  }

  remove(slug: string, project?: string): Result<string, AppError> {
    const current = this.read(slug, project);
    if (!current.ok) return current;
    const shelf = this.shelfOf(project);
    const removed = shelf.documents.remove(folderOf(shelf, slug));
    return removed.ok ? ok(slug) : removed;
  }

  /** A estante dos agentes; a de uma pasta de um contexto é a do principal dele. */
  private shelfOf(project: string | undefined): Shelf {
    const home = project === undefined ? undefined : this.home?.home(project);
    const place = placeOf(home?.ok === true ? home.value : project);
    return { ...place, documents: place.disk ? this.disk : this.documents };
  }
}
