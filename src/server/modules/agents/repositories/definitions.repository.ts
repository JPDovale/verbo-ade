import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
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

/** A pasta dos agentes, na pasta de configuração (`~/.verbo-ade`): uma pasta por agente. */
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

/** Onde um problema da listagem aponta: o `agent.md` de uma pasta, ou a entrada que não é uma pasta. */
function findingPath(entry: Entry | undefined): string {
  if (!entry) return FOLDER;
  return entry.kind === 'folder' ? pathOf(entry.name) : `${FOLDER}/${entry.name}`;
}

function folderOf(slug: string): string {
  return `${FOLDER}/${slug}`;
}

function pathOf(slug: string): string {
  return `${folderOf(slug)}/${FILE}`;
}

/**
 * Os agentes como pastas `agents/<slug>/`: o `agent.md` (frontmatter validado e o prompt de sistema no
 * corpo) e a pasta `memories/`, criada junto com o agente.
 */
export class DefinitionsRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  read(slug: string): Result<Agent, AppError> {
    const name = checkSlug(slug);
    if (!name.ok) return name;
    const document = this.documents.readMarkdown(pathOf(slug));
    if (!document.ok) return document;
    const frontmatter = agentFrontmatterSchema.safeParse(document.value.data);
    if (!frontmatter.success)
      return fail({
        code: 'invalid-agent',
        message: `${pathOf(slug)}: ${describeIssues(frontmatter.error)}`,
      });
    return ok({ ...frontmatter.data, slug, systemPrompt: document.value.body });
  }

  list(): Result<Library, AppError> {
    const entries = this.documents.list(FOLDER);
    if (!entries.ok) return entries;
    const results = entries.value.map((entry) => {
      if (entry.kind !== 'folder')
        return fail({
          code: 'stray',
          message: `${FOLDER}/${entry.name}: a pasta agents só guarda uma pasta por agente.`,
        });
      return this.read(entry.name);
    });
    return ok({
      agents: results.flatMap((result) => (result.ok ? [result.value] : [])),
      invalid: results.flatMap((result, index) =>
        result.ok
          ? []
          : [
              {
                scope: 'config',
                path: findingPath(entries.value[index]),
                message: result.error.message,
              },
            ],
      ),
    });
  }

  write(agent: Agent): Result<Agent, AppError> {
    const { slug, systemPrompt, ...frontmatter } = agent;
    const name = checkSlug(slug);
    if (!name.ok) return name;
    const written = this.documents.writeMarkdown(pathOf(slug), {
      data: frontmatter,
      body: systemPrompt,
    });
    if (!written.ok) return written;
    const memories = this.documents.prepare(`${folderOf(slug)}/${MEMORIES}`);
    return memories.ok ? ok(agent) : memories;
  }

  remove(slug: string): Result<string, AppError> {
    const current = this.read(slug);
    if (!current.ok) return current;
    const removed = this.documents.remove(folderOf(slug));
    return removed.ok ? ok(slug) : removed;
  }
}
