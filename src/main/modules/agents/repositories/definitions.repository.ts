import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  agentFrontmatterSchema,
  slugSchema,
  type Agent,
} from '../../../../shared/schemas/agent.schema';
import type { Finding } from '../../../../shared/schemas/settings.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** A pasta dos agentes, na pasta de configuração (`~/.imago`). */
const FOLDER = 'agents';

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

function pathOf(slug: string): string {
  return `${FOLDER}/${slug}.md`;
}

/** Os agentes como arquivos `agents/<slug>.md`: frontmatter validado e o prompt de sistema no corpo. */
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
      const path = `${FOLDER}/${entry.name}`;
      if (entry.kind !== 'file' || !entry.name.endsWith('.md'))
        return fail({ code: 'stray', message: `${path}: a pasta agents só guarda arquivos .md.` });
      return this.read(entry.name.slice(0, -'.md'.length));
    });
    return ok({
      agents: results.flatMap((result) => (result.ok ? [result.value] : [])),
      invalid: results.flatMap((result, index) =>
        result.ok
          ? []
          : [
              {
                scope: 'config',
                path: `${FOLDER}/${entries.value[index]?.name ?? ''}`,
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
    return written.ok ? ok(agent) : written;
  }

  remove(slug: string): Result<string, AppError> {
    const current = this.read(slug);
    if (!current.ok) return current;
    const removed = this.documents.remove(pathOf(slug));
    return removed.ok ? ok(slug) : removed;
  }
}
