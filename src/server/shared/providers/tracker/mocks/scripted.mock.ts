import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import {
  TrackerProvider,
  type IssueChange,
  type IssueState,
  type Label,
  type NewIssue,
  type OpenedIssue,
  type Relabel,
  type Repo,
} from '../tracker.provider';

/** O roteiro do dublê: o que cada método devolve (sem ele, dá certo). */
export interface TrackerScript {
  /** Os labels do repositório (sem ele, nenhum). */
  readonly labels?: Result<readonly string[], AppError>;
  readonly createLabel?: Result<void, AppError>;
  readonly open?: Result<OpenedIssue, AppError>;
  /** A issue (sem ele, uma issue sem labels). */
  readonly issue?: Result<IssueState, AppError>;
  readonly relabel?: Result<void, AppError>;
  readonly edit?: Result<string, AppError>;
  readonly comment?: Result<string, AppError>;
}

/** Uma chamada ao dublê: o método, o repositório e o que ele recebeu. */
export type TrackerCall =
  | { readonly method: 'labels'; readonly at: Repo }
  | { readonly method: 'createLabel'; readonly at: Repo; readonly label: Label }
  | { readonly method: 'open'; readonly at: Repo; readonly issue: NewIssue }
  | { readonly method: 'issue'; readonly at: Repo; readonly number: number }
  | {
      readonly method: 'relabel';
      readonly at: Repo;
      readonly number: number;
      readonly change: Relabel;
    }
  | {
      readonly method: 'edit';
      readonly at: Repo;
      readonly number: number;
      readonly change: IssueChange;
    }
  | {
      readonly method: 'comment';
      readonly at: Repo;
      readonly number: number;
      readonly body: string;
    };

/** As issues de um repositório que seguem o roteiro dado e anotam cada chamada (`calls`). */
export class ScriptedMock extends TrackerProvider {
  readonly calls: TrackerCall[] = [];

  constructor(private readonly script: TrackerScript = {}) {
    super();
  }

  override labels(at: Repo): Promise<Result<readonly string[], AppError>> {
    this.calls.push({ method: 'labels', at });
    return Promise.resolve(this.script.labels ?? ok([]));
  }

  override createLabel(at: Repo, label: Label): Promise<Result<void, AppError>> {
    this.calls.push({ method: 'createLabel', at, label });
    return Promise.resolve(this.script.createLabel ?? { ok: true, value: undefined });
  }

  override open(at: Repo, issue: NewIssue): Promise<Result<OpenedIssue, AppError>> {
    this.calls.push({ method: 'open', at, issue });
    const url = `https://github.com/${at.repository}/issues/31`;
    return Promise.resolve(this.script.open ?? ok({ number: 31, url }));
  }

  override issue(at: Repo, number: number): Promise<Result<IssueState, AppError>> {
    this.calls.push({ method: 'issue', at, number });
    return Promise.resolve(this.script.issue ?? ok({ labels: [], pullRequest: false }));
  }

  override relabel(at: Repo, number: number, change: Relabel): Promise<Result<void, AppError>> {
    this.calls.push({ method: 'relabel', at, number, change });
    return Promise.resolve(this.script.relabel ?? { ok: true, value: undefined });
  }

  override edit(at: Repo, number: number, change: IssueChange): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'edit', at, number, change });
    const url = `https://github.com/${at.repository}/issues/${String(number)}`;
    return Promise.resolve(this.script.edit ?? ok(url));
  }

  override comment(at: Repo, number: number, body: string): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'comment', at, number, body });
    const url = `https://github.com/${at.repository}/issues/${String(number)}#issuecomment-1`;
    return Promise.resolve(this.script.comment ?? ok(url));
  }
}
