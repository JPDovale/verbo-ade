import type { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import {
  BACKGROUND_LIMIT,
  machineFileStored,
  type MachineLimits,
} from '../../../../shared/schemas/machine.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Na pasta privada: os limites desta máquina. */
const FILE = 'machine.yaml';

/** O arquivo não existe, ou não é um YAML: conta como sem limite (os outros erros voltam). */
const ABSENT: readonly string[] = ['not-found', 'invalid-format'];

/** Os limites como o servidor os dá: o de `background` sempre vem (sem a chave, o padrão). */
type Limits = MachineLimits & { readonly background: number };

/** Os limites das filas, que podem ficar sem limite (`null`): testes, sandboxes no ar e comandos. */
type Queue = Exclude<keyof MachineLimits, 'background'>;

/** As chaves do `machine.yaml` como estão gravadas (nenhuma, sem o arquivo ou com um que não vale). */
type Stored = z.infer<typeof machineFileStored.schema>['limits'];

/**
 * Os limites desta máquina (`machine.yaml` na pasta privada, nunca versionada: o número vale para
 * esta máquina), somando todos os projetos. Um arquivo que não vale conta como sem limite (e com o
 * padrão dos comandos em background): nenhuma fila cai por ele. Quem chamou `watch` é avisado depois
 * de cada gravação (as filas andam).
 */
export class LimitsRepository {
  private readonly watchers: (() => void)[] = [];

  constructor(private readonly documents: DocumentsProvider) {}

  /**
   * Os quatro limites; uma chave de fila ausente (ou o arquivo inteiro) é sem limite (`null`), e a dos
   * comandos em background ausente é o padrão (8).
   */
  read(): Result<Limits, AppError> {
    const stored = this.stored();
    if (!stored.ok) return stored;
    const { tests, sandboxes, commands, background } = stored.value;
    return ok({
      tests: tests ?? null,
      sandboxes: sandboxes ?? null,
      commands: commands ?? null,
      background: background ?? BACKGROUND_LIMIT,
    });
  }

  /**
   * Um limite: o de uma fila, sem ele (ou sem como ler o arquivo), é sem limite (`null`); o dos
   * comandos em background é sempre um número (sem como ler, o padrão).
   */
  limit(kind: 'background'): number;
  limit(kind: Queue): number | null;
  limit(kind: keyof MachineLimits): number | null {
    const limits = this.read();
    if (kind === 'background') return limits.ok ? limits.value.background : BACKGROUND_LIMIT;
    return limits.ok ? limits.value[kind] : null;
  }

  /**
   * Grava os limites (o arquivo inteiro, sem as chaves sem limite) e avisa quem observa. Sem
   * `background` (de um cliente que não o conhece), fica o que o arquivo já tinha.
   */
  write(limits: MachineLimits): Result<Limits, AppError> {
    const stored = this.stored();
    const background = limits.background ?? (stored.ok ? stored.value.background : undefined);
    const all = { ...limits, background };
    const kept = Object.fromEntries(
      Object.entries(all).filter(([, limit]) => limit !== null && limit !== undefined),
    );
    const written = this.documents.writeData(FILE, { version: 1, limits: kept });
    if (!written.ok) return written;
    for (const watcher of this.watchers) watcher();
    return ok({ ...limits, background: background ?? BACKGROUND_LIMIT });
  }

  /** Avisa `watcher` depois de cada gravação. */
  watch(watcher: () => void): void {
    this.watchers.push(watcher);
  }

  /** As chaves gravadas; sem o arquivo, ou com um que não vale, nenhuma. */
  private stored(): Result<Stored, AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return ABSENT.includes(data.error.code) ? ok({}) : data;
    const file = machineFileStored.safeParse(data.value);
    return ok(file.success ? file.data.limits : {});
  }
}
