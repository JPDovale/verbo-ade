import { testsEvents } from '../../../../shared/contracts/tests.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { WaitsFor } from '../../../../shared/schemas/machine.schema';
import {
  type SuiteResult,
  type TestCacheEntry,
  testCacheFileStored,
  type TestRun,
  testRunFileStored,
} from '../../../../shared/schemas/sandbox.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Na pasta de configuração: uma pasta por execução. */
const FOLDER = 'tests';

/** O tanto de saída guardado por execução: passou disso, o começo vai embora. */
const LOG = 2 * 1024 * 1024;

/** Só o fim, até `LOG`. */
function tail(text: string): string {
  return text.length > LOG ? text.slice(text.length - LOG) : text;
}

/** O cache das baterias que passaram, ao lado das execuções. */
const CACHE = `${FOLDER}/cache.yaml`;

/** O que se grava de uma execução: tudo menos a fila (quantas na frente e o motivo da espera). */
type Stored = Omit<TestRun, 'ahead' | 'waitsFor'>;

/**
 * Uma execução: o que a interface vê (sem a fila), o pedido de cancelar, quem espera ela acabar e,
 * na fila, o último motivo da espera avisado aos clientes (só na memória).
 */
interface Entry {
  run: Stored;
  cancelled: boolean;
  waiting: ((run: TestRun) => void)[];
  told?: WaitsFor | undefined;
}

/** Quantas execuções terminadas ficam no disco: passou disso, as mais antigas saem (a pasta inteira). */
const KEPT = 200;

/** Os estados de quem já terminou. */
const OVER: readonly TestRun['status'][] = ['passed', 'failed', 'cancelled', 'error'];

/**
 * A fila de testes desta máquina, gravada na pasta de configuração (`tests/<id>/run.yaml`, e a saída
 * em `output.log`): as execuções (das terminadas, só as `KEPT` mais novas) e o pedido de cancelar de
 * cada uma. Uma execução ou um cache que não valem vão para a quarentena, nunca somem calados. Ela é lida
 * uma vez (na primeira consulta) e cada mudança vai para o disco na hora, para a fila se recuperar
 * quando o servidor subir de novo. Quem espera uma execução acabar só fica na memória. Ao lado, o
 * cache das baterias que passaram (`tests/cache.yaml`), que outra execução com a
 * mesma chave reaproveita em vez de rodar (o que entra nele e o que se reaproveita é dos services).
 * Com um limite de testes da máquina, quem espera diz por quê, calculado na leitura (como quantas
 * estão na frente), pelo limite e pelo `parallel` de cada projeto da última vez que a fila andou.
 */
export class QueueRepository {
  private loaded: Entry[] | undefined;
  private cached: TestCacheEntry[] | undefined;
  /** Congelada (o servidor saindo), nada mais vai para o disco. */
  private frozen = false;
  /** O limite de testes da máquina (`null`: sem limite), o da última leitura. */
  private bound: number | null = null;
  /** De onde o limite é relido (a montagem: o `machine.yaml`); sem um, nenhum limite. */
  private reader: () => number | null = () => null;
  /** O `parallel` de cada projeto da última vez que a fila dele andou. */
  private readonly parallel = new Map<string, number>();

  /** Com o transporte, cada execução gravada é avisada aos clientes (`tests:changed`). */
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly transport?: TransportProvider,
  ) {}

  add(run: TestRun): Result<TestRun, AppError> {
    const { ahead: _ahead, waitsFor: _waitsFor, ...stored } = run;
    const entry = { run: stored, cancelled: false, waiting: [] };
    // A fila é lida antes de gravar a nova: senão a leitura a acharia no disco e ela entraria duas vezes.
    const entries = this.entries();
    const written = this.persist(entry);
    if (!written.ok) return written;
    entries.push(entry);
    this.prune();
    return ok(this.view(entry));
  }

  /** Tira do disco e da fila as execuções terminadas mais antigas, além das `KEPT` mais novas. */
  private prune(): void {
    if (this.frozen) return;
    const entries = this.entries();
    const over = entries.filter((entry) => OVER.includes(entry.run.status));
    const gone = new Set(over.slice(0, Math.max(0, over.length - KEPT)));
    if (gone.size === 0) return;
    gone.forEach((entry) => this.documents.remove(`${FOLDER}/${entry.run.id}`));
    this.loaded = entries.filter((entry) => !gone.has(entry));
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

  /** As execuções na fila, de todos os projetos, na ordem de chegada. */
  queued(): TestRun[] {
    return this.entries()
      .filter((entry) => entry.run.status === 'queued')
      .map((entry) => this.view(entry));
  }

  /** Quantas execuções rodam numa vaga agora, somando todos os projetos (o cache não ocupa vaga). */
  running(): number {
    return this.entries().filter(
      (entry) => entry.run.status === 'running' && entry.run.slot !== null,
    ).length;
  }

  /** De onde reler o limite de testes da máquina (a montagem, ao subir), já lido uma vez. */
  readMachine(reader: () => number | null): void {
    this.reader = reader;
    this.bound = reader();
  }

  /**
   * Relê o limite de testes da máquina (a fila, quando decide quem começa) e diz se ele mudou desde a
   * última leitura: o arquivo editado à mão, apagado ou que não vale mais vale na hora.
   */
  reread(): boolean {
    const limit = this.reader();
    const changed = limit !== this.bound;
    this.bound = limit;
    return changed;
  }

  /** O limite de testes da máquina da última leitura (`null`: sem limite). */
  machine(): number | null {
    return this.bound;
  }

  /**
   * A fila andou: guarda o `parallel` dos projetos dados e avisa (`tests:changed`, sem gravar nada)
   * cada execução na fila cujo motivo da espera mudou desde o último aviso.
   */
  moved(parallel: ReadonlyMap<string, number>): void {
    for (const [project, slots] of parallel) this.parallel.set(project, slots);
    for (const entry of this.entries()) {
      if (entry.run.status !== 'queued') continue;
      const reason = this.reasonOf(entry.run.project);
      if (entry.told === reason) continue;
      entry.told = reason;
      const { project, id } = entry.run;
      this.transport?.publish(testsEvents.changed, { project, id }, id);
    }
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

  update(id: string, change: Partial<Omit<Stored, 'id'>>): TestRun | undefined {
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

  /** Guarda o cache das baterias (o que entra e o que sai dele é dos services dos testes). */
  store(entries: TestCacheEntry[]): void {
    this.cached = entries;
    if (!this.frozen) this.documents.writeData(CACHE, { version: 1, entries });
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

  /**
   * As baterias no cache, lidas do disco na primeira vez. Um arquivo estragado vai para a quarentena
   * e vale um cache vazio.
   */
  cache(): readonly TestCacheEntry[] {
    if (this.cached === undefined) {
      const data = this.documents.readData(CACHE);
      const file = data.ok ? testCacheFileStored.safeParse(data.value) : undefined;
      const absent = !data.ok && data.error.code === 'not-found';
      if (!absent && file?.success !== true && !this.frozen) this.documents.quarantine(CACHE);
      this.cached = file?.success === true ? file.data.entries : [];
    }
    return this.cached;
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
      .flatMap((folder): Entry[] => {
        const data = this.documents.readData(`${FOLDER}/${folder.name}/run.yaml`);
        if (!data.ok && data.error.code === 'not-found') return [];
        const file = data.ok ? testRunFileStored.safeParse(data.value) : undefined;
        if (file?.success === true)
          return [{ run: file.data.run, cancelled: file.data.cancelled, waiting: [] }];
        // Uma execução que não vale não some calada: a pasta inteira vai para a quarentena.
        if (!this.frozen) this.documents.quarantine(`${FOLDER}/${folder.name}`);
        return [];
      })
      .toSorted((one, other) => one.run.created.localeCompare(other.run.created));
  }

  private persist(entry: Entry): Result<string, AppError> {
    if (this.frozen) return ok(entry.run.id);
    const written = this.documents.writeData(`${FOLDER}/${entry.run.id}/run.yaml`, {
      version: 1,
      run: entry.run,
      cancelled: entry.cancelled,
    });
    const { project, id } = entry.run;
    if (written.ok) this.transport?.publish(testsEvents.changed, { project, id }, id);
    return written;
  }

  private entryOf(id: string): Entry | undefined {
    return this.entries().find((entry) => entry.run.id === id);
  }

  /**
   * Por que uma execução do projeto espera agora, com um limite da máquina: as vagas do projeto
   * cheias (`project`), ou só a máquina (`machine`). Sem ele, nada a dizer.
   */
  private reasonOf(project: string): WaitsFor | undefined {
    if (this.bound === null) return undefined;
    const full = this.busy(project).length >= (this.parallel.get(project) ?? 1);
    return full ? 'project' : 'machine';
  }

  /** A execução com quantas da mesma fila estão na frente dela e, na fila, o motivo da espera. */
  private view(entry: Entry): TestRun {
    const { run } = entry;
    if (run.status !== 'queued') return { ...run, ahead: 0 };
    const queued = this.entries().filter(
      (other) => other.run.project === run.project && other.run.status === 'queued',
    );
    const waitsFor = this.reasonOf(run.project);
    return {
      ...run,
      ahead: queued.indexOf(entry),
      ...(waitsFor === undefined ? {} : { waitsFor }),
    };
  }
}
