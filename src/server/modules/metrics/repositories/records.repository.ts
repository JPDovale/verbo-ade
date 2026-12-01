import type { AppError } from '../../../../shared/kernel/error';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  executionSchema,
  pullEventSchema,
  taskPullSchema,
  type Execution,
  type PullEvent,
  type TaskPull,
} from '../../../../shared/schemas/metrics.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

const PULL = /^https:\/\/github\.com\/([\w-]+\/(?!\.{1,2}\/)[\w.-]+)\/pull\/([1-9]\d*)$/i;

function eventFolder(project: string, url: string): string | undefined {
  const match = PULL.exec(url);
  if (!match) return undefined;
  return `${verboFolderOf(project)}/metrics/pull-requests/${match[1]?.toLowerCase()}/${match[2]}`;
}

/** Se o PR novo diz mais que o gravado: aberto pelo agente, ou com as interações que faltavam. */
function better(next: TaskPull, before: TaskPull): boolean {
  if (next.openedByAgent !== before.openedByAgent) return next.openedByAgent;
  return (
    before.humanInteractionsBeforeOpen === undefined &&
    next.humanInteractionsBeforeOpen !== undefined
  );
}

/** Lê a execução e as observações versionadas, inclusive as vindas de outros clones. */
export class RecordsRepository {
  constructor(private readonly disk: DocumentsProvider) {}

  runs(project: string): Result<Execution[], AppError> {
    const files = this.files(`${verboFolderOf(project)}/metrics/runs`, 3);
    if (!files.ok) return files;
    const executions: Execution[] = [];
    for (const path of files.value) {
      const data = this.disk.readData(path);
      if (!data.ok) return data;
      const parsed = executionSchema.safeParse(data.value);
      if (!parsed.success) return this.invalid(path);
      executions.push(parsed.data);
    }
    return ok(executions);
  }

  events(project: string, url: string): Result<PullEvent[], AppError> {
    const folder = eventFolder(project, url);
    if (folder === undefined) return this.invalid(url);
    const files = this.files(folder, 0);
    if (!files.ok) return files;
    const events: PullEvent[] = [];
    for (const path of files.value) {
      const data = this.disk.readData(path);
      if (!data.ok) return data;
      const event = pullEventSchema.safeParse(data.value);
      if (!event.success || event.data.pullRequest.toLowerCase() !== url.toLowerCase())
        return this.invalid(path);
      events.push(event.data);
    }
    return ok(events.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at)));
  }

  append(project: string, entry: PullEvent): Result<string, AppError> {
    const folder = eventFolder(project, entry.pullRequest);
    const parsed = pullEventSchema.safeParse(entry);
    if (folder === undefined || !parsed.success) return this.invalid(entry.pullRequest);
    const event = {
      ...parsed.data,
      pullRequest: entry.pullRequest.toLowerCase(),
      evidence: entry.evidence.toLowerCase(),
    };
    const ref = event.evidence.split('/').at(-1);
    const when = Date.parse(event.at);
    return this.disk.publish(
      `${folder}/${event.kind}-${when}-${ref}.json`,
      `${JSON.stringify(event, null, 2)}\n`,
      true,
    );
  }

  /** Os PRs gravados por tarefa (`metrics/tasks/<tarefa>/<repo>--<número>.json`). */
  taskPulls(project: string): Result<TaskPull[], AppError> {
    const root = `${verboFolderOf(project)}/metrics/tasks`;
    const tasks = this.disk.list(root);
    if (!tasks.ok) return tasks.error.code === 'not-found' ? ok([]) : tasks;
    const pulls: TaskPull[] = [];
    for (const task of tasks.value) {
      if (task.kind !== 'folder') continue;
      const files = this.files(`${root}/${task.name}`, 0);
      if (!files.ok) return files;
      for (const path of files.value) {
        const data = this.disk.readData(path);
        if (!data.ok) return data;
        const parsed = taskPullSchema.safeParse(data.value);
        if (!parsed.success || parsed.data.taskId !== task.name) return this.invalid(path);
        pulls.push(parsed.data);
      }
    }
    return ok(pulls);
  }

  /**
   * Grava o PR na tarefa. Uma tarefa tem um PR só: com outro já gravado, ela fica com ele e este não
   * entra. O mesmo PR só é trocado por um melhor: aberto pelo agente vence o que já existia, e com as
   * interações medidas vence sem elas.
   */
  linkTask(project: string, pull: TaskPull): Result<TaskPull, AppError> {
    const parsed = taskPullSchema.safeParse({ ...pull, url: pull.url.toLowerCase() });
    const match = PULL.exec(pull.url);
    if (!parsed.success || !match) return this.invalid(pull.url);
    const next = parsed.data;
    const name = `${match[1]?.toLowerCase().replace('/', '--')}--${match[2]}.json`;
    const folder = `${verboFolderOf(project)}/metrics/tasks/${next.taskId}`;
    const path = `${folder}/${name}`;
    const other = this.otherPull(folder, name);
    if (other !== undefined) return other;
    const stored = this.disk.readData(path);
    const before = stored.ok ? taskPullSchema.safeParse(stored.value).data : undefined;
    if (before !== undefined && !better(next, before)) return ok(before);
    const written = this.disk.publish(path, `${JSON.stringify(next, null, 2)}\n`, true);
    return written.ok ? ok(next) : written;
  }

  /** O PR que a tarefa já tem, se é outro que não `name` (a tarefa fica com ele). */
  private otherPull(folder: string, name: string): Result<TaskPull, AppError> | undefined {
    const siblings = this.disk.list(folder);
    const other = siblings.ok
      ? siblings.value.find((entry) => entry.kind === 'file' && entry.name !== name)
      : undefined;
    if (other === undefined) return undefined;
    const path = `${folder}/${other.name}`;
    const data = this.disk.readData(path);
    if (!data.ok) return data;
    const kept = taskPullSchema.safeParse(data.value);
    return kept.success ? ok(kept.data) : this.invalid(path);
  }

  private files(folder: string, depth: number): Result<string[], AppError> {
    const entries = this.disk.list(folder);
    if (!entries.ok) return entries;
    const paths: string[] = [];
    for (const entry of entries.value) {
      const path = `${folder}/${entry.name}`;
      if (depth === 0 && entry.kind === 'file' && entry.name.endsWith('.json')) paths.push(path);
      if (depth === 0 || entry.kind !== 'folder' || !/^\d{2,4}$/.test(entry.name)) continue;
      const child = this.files(path, depth - 1);
      if (!child.ok) return child;
      paths.push(...child.value);
    }
    return ok(paths);
  }

  private invalid(path: string): Result<never, AppError> {
    return fail({ code: 'invalid-metrics', message: `Registro de métricas inválido: ${path}` });
  }
}
