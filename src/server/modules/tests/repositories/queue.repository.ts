import { testsEvents } from '../../../../shared/contracts/tests.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { fingerprint } from '../../../../shared/kernel/fingerprint';
import { ok, type Result } from '../../../../shared/kernel/result';
import {
  type Recipe,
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

/** Só o fim, até `size` (por padrão, `LOG`). */
function tail(text: string, size = LOG): string {
  return text.length > size ? text.slice(text.length - size) : text;
}

/** O cache das baterias que passaram, ao lado das execuções. */
const CACHE = `${FOLDER}/cache.yaml`;

/** Quantas baterias o cache guarda: passou disso, as mais antigas saem. */
const CACHED = 500;

/** O tanto do fim da saída guardado por bateria no cache (de uma que passou, pouco importa). */
const CACHED_TAIL = 1000;

/**
 * A chave de uma bateria numa execução: a árvore da foto (o código, com o que não foi commitado), a
 * base (`VERBO_BASE`), o id e o resumo do que a define na receita (o comando, o limite, o setup, as
 * variáveis e os arquivos que entram na cópia). Sem a árvore (uma execução antiga) ou sem a bateria
 * na receita, nenhuma.
 */
function keyOf(run: Omit<TestRun, 'ahead'>, recipe: Recipe, id: string): string | undefined {
  const suite = recipe.tests?.suites.find((one) => one.id === id);
  if (run.tree === undefined || suite === undefined) return undefined;
  const definition = JSON.stringify([
    suite.run,
    suite.timeout,
    recipe.setup,
    recipe.env,
    recipe.copy,
    recipe.compose,
    recipe.tests?.envFile ?? null,
  ]);
  return [run.tree, run.base ?? '-', id, fingerprint(definition)].join(' ');
}

/** Uma execução: o que a interface vê (sem a fila), o pedido de cancelar e quem espera ela acabar. */
interface Entry {
  run: Omit<TestRun, 'ahead'>;
  cancelled: boolean;
  waiting: ((run: TestRun) => void)[];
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
 * cache das baterias que passaram (`tests/cache.yaml`, até `CACHED`), que outra execução com a
 * mesma chave reaproveita em vez de rodar.
 */
export class QueueRepository {
  private loaded: Entry[] | undefined;
  private cached: TestCacheEntry[] | undefined;
  /** Congelada (o servidor saindo), nada mais vai para o disco. */
  private frozen = false;

  /** Com o transporte, cada execução gravada é avisada aos clientes (`tests:changed`). */
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly transport?: TransportProvider,
  ) {}

  add(run: TestRun): Result<TestRun, AppError> {
    const { ahead: _ahead, ...stored } = run;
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

  /**
   * O resultado de uma bateria que já passou com a mesma chave (a mesma foto, a mesma base e a mesma
   * definição na receita), marcado com a execução de onde veio. Uma execução `fresh` não reaproveita.
   */
  recall(run: Omit<TestRun, 'ahead'>, recipe: Recipe, suite: string): SuiteResult | undefined {
    const key = run.fresh === true ? undefined : keyOf(run, recipe, suite);
    const found = key === undefined ? undefined : this.cache().find((entry) => entry.key === key);
    if (found === undefined) return undefined;
    const { code, seconds, tail: said } = found;
    return { suite, status: 'passed', code, seconds, tail: said, reused: found.run };
  }

  /**
   * Guarda o resultado de uma bateria que rodou: a que passou entra no cache (no fim; as mais antigas
   * saem), a que falhou ou passou do limite sai dele (o passe com a mesma chave não é de confiança).
   */
  remember(run: Omit<TestRun, 'ahead'>, recipe: Recipe, result: SuiteResult): void {
    if (result.reused !== undefined || result.status === 'skipped') return;
    const key = keyOf(run, recipe, result.suite);
    if (key === undefined) return;
    const kept = this.cache().filter((entry) => entry.key !== key);
    const passed = result.status === 'passed';
    if (!passed && kept.length === this.cache().length) return;
    const { suite, code, seconds } = result;
    const added = { key, run: run.id, suite, code, seconds, tail: tail(result.tail, CACHED_TAIL) };
    this.cached = passed ? [...kept, added].slice(-CACHED) : kept;
    if (!this.frozen) this.documents.writeData(CACHE, { version: 1, entries: this.cached });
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
  private cache(): TestCacheEntry[] {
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
