import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { machineFileStored, type MachineLimits } from '../../../../shared/schemas/machine.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Na pasta privada: os limites desta máquina. */
const FILE = 'machine.yaml';

/** Sem o arquivo (ou com um que não vale): nenhum limite da máquina, só os dos projetos. */
const NONE: MachineLimits = { tests: null, sandboxes: null, commands: null };

/** O arquivo não existe, ou não é um YAML: conta como sem limite (os outros erros voltam). */
const ABSENT: readonly string[] = ['not-found', 'invalid-format'];

/** Um dos limites: o das execuções de testes, o dos sandboxes no ar ou o dos comandos da fila. */
type Kind = keyof MachineLimits;

/**
 * Os limites desta máquina (`machine.yaml` na pasta privada, nunca versionada: o número vale para
 * esta máquina), somando todos os projetos. Um arquivo que não vale conta como sem limite: nenhuma
 * fila cai por ele. Quem chamou `watch` é avisado depois de cada gravação (as filas andam).
 */
export class LimitsRepository {
  private readonly watchers: (() => void)[] = [];

  constructor(private readonly documents: DocumentsProvider) {}

  /** Os três limites; uma chave ausente (ou o arquivo inteiro) é sem limite (`null`). */
  read(): Result<MachineLimits, AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return ABSENT.includes(data.error.code) ? ok(NONE) : data;
    const file = machineFileStored.safeParse(data.value);
    if (!file.success) return ok(NONE);
    const { tests, sandboxes, commands } = file.data.limits;
    return ok({ tests: tests ?? null, sandboxes: sandboxes ?? null, commands: commands ?? null });
  }

  /** Um limite, para as filas: sem ele, ou sem como ler o arquivo, sem limite (`null`). */
  limit(kind: Kind): number | null {
    const limits = this.read();
    return limits.ok ? limits.value[kind] : null;
  }

  /** Grava os três (o arquivo inteiro, sem as chaves sem limite) e avisa quem observa. */
  write(limits: MachineLimits): Result<MachineLimits, AppError> {
    const kept = Object.fromEntries(Object.entries(limits).filter(([, limit]) => limit !== null));
    const written = this.documents.writeData(FILE, { version: 1, limits: kept });
    if (!written.ok) return written;
    for (const watcher of this.watchers) watcher();
    return ok(limits);
  }

  /** Avisa `watcher` depois de cada gravação. */
  watch(watcher: () => void): void {
    this.watchers.push(watcher);
  }
}
