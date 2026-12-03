import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugify } from '../../../../shared/kernel/slug';
import type { TriggerFile } from '../../../../shared/schemas/trigger.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import type { FilesRepository } from '../repositories/files.repository';
import type { StateRepository } from '../repositories/state.repository';

/** O que gravar: o projeto, o gatilho (sem slug, um novo) e o arquivo. */
export interface Saving extends TriggerFile {
  readonly project: string;
  readonly slug?: string | undefined;
}

/**
 * Grava o arquivo de um gatilho em `.verbo/triggers/<slug>.yaml`, com um agente que existe no
 * projeto, e diz o slug. Um novo ganha o slug do nome (sem repetir um que já existe). Editar um
 * gatilho (mesmo um cujo arquivo não se lê) recomeça a contagem dos horários: os que passaram com o
 * cron antigo não disparam.
 */
export class WriteService {
  constructor(
    private readonly files: FilesRepository,
    private readonly definitions: DefinitionsRepository,
    private readonly state: StateRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute({ project, slug, ...file }: Saving): Result<string, AppError> {
    const agent = this.definitions.read(file.agent, project);
    if (!agent.ok)
      return fail({
        code: agent.error.code,
        message: `O agente ${file.agent} não está neste projeto: ${agent.error.message}`,
      });
    if (slug !== undefined) return this.edit(project, slug, file);
    const free = this.freeSlug(project, file.name);
    if (!free.ok) return free;
    const written = this.files.write(project, free.value, file);
    return written.ok ? free : written;
  }

  private edit(project: string, slug: string, file: TriggerFile): Result<string, AppError> {
    // Um arquivo que existe e não se lê pode ser consertado gravando por cima.
    const current = this.files.read(project, slug);
    if (!current.ok && current.error.code === 'not-found') return current;
    const written = this.files.write(project, slug, file);
    if (!written.ok) return written;
    const now = this.clock.now();
    if (!now.ok) return now;
    const handled = this.state.handle(project, slug, now.value);
    return handled.ok ? ok(slug) : handled;
  }

  /** O slug do nome, com um número no fim se já há um gatilho com ele. */
  private freeSlug(project: string, name: string): Result<string, AppError> {
    const base = slugify(name) || 'gatilho';
    for (let index = 1; index <= 100; index++) {
      const candidate = index === 1 ? base : `${base}-${String(index)}`;
      const existing = this.files.read(project, candidate);
      if (!existing.ok && existing.error.code === 'not-found') return ok(candidate);
    }
    return fail({ code: 'taken', message: `Já há gatilhos demais com o nome ${name}.` });
  }
}
