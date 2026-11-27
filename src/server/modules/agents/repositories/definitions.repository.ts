import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { placeOf, type Place } from '../../../../shared/kernel/place';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  agentFrontmatterSchema,
  slugSchema,
  type Agent,
} from '../../../../shared/schemas/agent.schema';
import type { Finding } from '../../../../shared/schemas/settings.schema';
import type {
  DocumentsProvider,
  Entry,
} from '../../../shared/providers/documents/documents.provider';

/** A pasta dos agentes, na pasta de configuração (`~/.verbo-ade`) ou na `.verbo` de um projeto. */
const FOLDER = 'agents';
/** Na pasta de um agente: a configuração (frontmatter) com o prompt de sistema (corpo). */
const FILE = 'agent.md';
/** Na pasta de um agente: as memórias dele (por enquanto, só a pasta). */
const MEMORIES = 'memories';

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
 * corpo) e a pasta `memories/`, criada junto com o agente. Sem projeto, os da pasta de configuração;
 * com um projeto (o caminho da raiz dele), os da `.verbo` dele, pelo provider com raiz no disco.
 */
export class DefinitionsRepository {
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly disk: DocumentsProvider,
  ) {}

  read(slug: string, project?: string): Result<Agent, AppError> {
    const name = checkSlug(slug);
    if (!name.ok) return name;
    const shelf = this.shelfOf(project);
    const document = shelf.documents.readMarkdown(pathOf(shelf, slug));
    if (!document.ok) return document;
    const frontmatter = agentFrontmatterSchema.safeParse(document.value.data);
    if (!frontmatter.success)
      return fail({
        code: 'invalid-agent',
        message: `${shelf.shown}${FOLDER}/${slug}/${FILE}: ${describeIssues(frontmatter.error)}`,
      });
    return ok({ ...frontmatter.data, slug, systemPrompt: document.value.body });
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

  write(agent: Agent, project?: string): Result<Agent, AppError> {
    const { slug, systemPrompt, ...frontmatter } = agent;
    const name = checkSlug(slug);
    if (!name.ok) return name;
    const shelf = this.shelfOf(project);
    const written = shelf.documents.writeMarkdown(pathOf(shelf, slug), {
      data: frontmatter,
      body: systemPrompt,
    });
    if (!written.ok) return written;
    const memories = shelf.documents.prepare(`${folderOf(shelf, slug)}/${MEMORIES}`);
    return memories.ok ? ok(agent) : memories;
  }

  remove(slug: string, project?: string): Result<string, AppError> {
    const current = this.read(slug, project);
    if (!current.ok) return current;
    const shelf = this.shelfOf(project);
    const removed = shelf.documents.remove(folderOf(shelf, slug));
    return removed.ok ? ok(slug) : removed;
  }

  private shelfOf(project: string | undefined): Shelf {
    const place = placeOf(project);
    return { ...place, documents: place.disk ? this.disk : this.documents };
  }
}
