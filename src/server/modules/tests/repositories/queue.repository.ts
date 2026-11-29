import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import {
  testRunFileSchema,
  type SuiteResult,
  type TestRun,
} from '../../../../shared/schemas/sandbox.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Na pasta de configuração: uma pasta por execução. */
const FOLDER = 'tests';

/** O tanto de saída guardado por execução: passou disso, o começo vai embora. */
const LOG = 2 * 1024 * 1024;

/** Só o fim, até `LOG`. */
function tail(text: string): string {
  return text.length > LOG ? text.slice(text.length - LOG) : text;
}

/** Uma execução: o que a interface vê (sem a fila), o pedido de cancelar e quem espera ela acabar. */
interface Entry {
  run: Omit<TestRun, 'ahead'>;
  cancelled: boolean;
  waiting: ((run: TestRun) => void)[];
}

/** Os estados de quem já terminou. */
const OVER: readonly TestRun['status'][] = ['passed', 'failed', 'cancelled', 'error'];

/**
 * A fila de testes desta máquina, gravada na pasta de configuração (`tests/<id>/run.yaml`, e a saída
 * em `output.log`): todas as execuções, sem limite, e o pedido de cancelar de cada uma. Ela é lida
 * uma vez (na primeira consulta) e cada mudança vai para o disco na hora, para a fila se recuperar
 * quando o servidor subir de novo. Quem espera uma execução acabar só fica na memória.
 */
export class QueueRepository {
  private loaded: Entry[] | undefined;
  /** Congelada (o servidor saindo), nada mais vai para o disco. */
  private frozen = false;

  constructor(private readonly documents: DocumentsProvider) {}

  add(run: TestRun): Result<TestRun, AppError> {
    const { ahead: _ahead, ...stored } = run;
    const entry = { run: stored, cancelled: false, waiting: [] };
    // A fila é lida antes de gravar a nova: senão a leitura a acharia no disco e ela entraria duas vezes.
    const entries = this.entries();
    const written = this.persist(entry);
    if (!written.ok) return written;
    entries.push(entry);
    return ok(this.view(entry));
  }

  /** A execução, com quantas estão na frente dela na fila do projeto. */
  get(id: string): TestRun | undefined {
    const entry = this.entryOf(id);
    return entry && this.view(entry);
  }

  /** As execuções de um projeto (ou todas), da mais nova para a mais antiga. */
  all(project?: string): TestRun[] {
    return this.entries()
      .filter((entry) => project === undefined || entry.run.project === project)
      .map((entry) => this.view(entry))
      .toReversed();
  }

  /** Os projetos com alguma execução na fila. */
  waiting(): string[] {
    const queued = this.entries().filter((entry) => entry.run.status === 'queued');
    return [...new Set(queued.map((entry) => entry.run.project))];
  }

  /** A próxima da fila do projeto, se alguma. */
  next(project: string): TestRun | undefined {
    const found = this.entries().find(
      (entry) => entry.run.project === project && entry.run.status === 'queued',
    );
    return found && this.view(found);
  }

  /** As vagas em uso no projeto. */
  busy(project: string): number[] {
    return this.entries().flatMap((entry) =>
      entry.run.project === project && entry.run.status === 'running' && entry.run.slot !== null
        ? [entry.run.slot]
        : [],
    );
  }

  update(id: string, change: Partial<Omit<TestRun, 'id' | 'ahead'>>): TestRun | undefined {
    const entry = this.entryOf(id);
    if (!entry) return undefined;
    entry.run = { ...entry.run, ...change };
    this.persist(entry);
    if (OVER.includes(entry.run.status)) {
      const done = this.view(entry);
      entry.waiting.splice(0).forEach((wake) => wake(done));
    }
    return this.view(entry);
  }

  /** Acrescenta um resultado de bateria. */
  record(id: string, result: SuiteResult): void {
    const entry = this.entryOf(id);
    if (!entry) return;
    entry.run = { ...entry.run, results: [...entry.run.results, result] };
    this.persist(entry);
  }

  /** Marca o pedido de cancelar (quem roda confere entre uma bateria e outra). */
  cancel(id: string): void {
    const entry = this.entryOf(id);
    if (!entry) return;
    entry.cancelled = true;
    this.persist(entry);
  }

  cancelled(id: string): boolean {
    return this.entryOf(id)?.cancelled ?? false;
  }

  /** Para de gravar: o disco fica como está agora (o servidor está saindo). */
  freeze(): void {
    this.frozen = true;
  }

  /** Guarda a saída de uma execução que terminou (só o fim, se for muito). */
  /** Guarda a saída: o texto limpo (`output.log`) e como um terminal o mostra (`output.ansi`). */
  keep(id: string, log: string, screen = ''): void {
    if (this.frozen) return;
    this.documents.writeText(`${FOLDER}/${id}/output.log`, tail(log));
    if (screen !== '') this.documents.writeText(`${FOLDER}/${id}/output.ansi`, tail(screen));
  }

  /** A saída guardada; `colored`, a do terminal (sem ela, como nas execuções antigas, a limpa). */
  log(id: string, colored = false): string {
    const screen = colored ? this.documents.readText(`${FOLDER}/${id}/output.ansi`) : undefined;
    if (screen?.ok) return screen.value;
    const text = this.documents.readText(`${FOLDER}/${id}/output.log`);
    return text.ok ? text.value : '';
  }

  /** O caminho do log guardado de uma execução que terminou (`null` se não há um). */
  logPath(id: string): string | null {
    if (!this.documents.readText(`${FOLDER}/${id}/output.log`).ok) return null;
    const folder = this.documents.prepare(`${FOLDER}/${id}`);
    return folder.ok ? `${folder.value}/output.log` : null;
  }

  /** Espera a execução terminar (na hora, se já terminou). */
  wait(id: string): Promise<TestRun | undefined> {
    const entry = this.entryOf(id);
    if (!entry) return Promise.resolve(entry);
    if (OVER.includes(entry.run.status)) return Promise.resolve(this.view(entry));
    return new Promise((wake) => {
      entry.waiting.push(wake);
    });
  }

  /** As execuções gravadas, lidas do disco na primeira vez, da mais antiga para a mais nova. */
  private entries(): Entry[] {
    this.loaded ??= this.read();
    return this.loaded;
  }

  private read(): Entry[] {
    const folders = this.documents.list(FOLDER);
    if (!folders.ok) return [];
    return folders.value
      .filter((entry) => entry.kind === 'folder')
      .flatMap((folder) => {
        const data = this.documents.readData(`${FOLDER}/${folder.name}/run.yaml`);
        const file = data.ok ? testRunFileSchema.safeParse(data.value) : undefined;
        return file?.success
          ? [{ run: file.data.run, cancelled: file.data.cancelled, waiting: [] }]
          : [];
      })
      .toSorted((one, other) => one.run.created.localeCompare(other.run.created));
  }

  private persist(entry: Entry): Result<string, AppError> {
    if (this.frozen) return ok(entry.run.id);
    return this.documents.writeData(`${FOLDER}/${entry.run.id}/run.yaml`, {
      version: 1,
      run: entry.run,
      cancelled: entry.cancelled,
    });
  }

  private entryOf(id: string): Entry | undefined {
    return this.entries().find((entry) => entry.run.id === id);
  }

  /** A execução com quantas da mesma fila estão na frente dela. */
  private view(entry: Entry): TestRun {
    const { run } = entry;
    if (run.status !== 'queued') return { ...run, ahead: 0 };
    const queued = this.entries().filter(
      (other) => other.run.project === run.project && other.run.status === 'queued',
    );
    return { ...run, ahead: queued.indexOf(entry) };
  }
}
