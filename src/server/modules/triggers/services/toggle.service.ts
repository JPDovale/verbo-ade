import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ArmScope } from '../../../../shared/schemas/trigger.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { StateRepository } from '../repositories/state.repository';
import type { PeoplePort, PersonPort } from '../../projects/public.port';

/**
 * Liga ou desliga um gatilho pelas duas portas: a da pessoa (o slug no arquivo dela em
 * `.verbo/people/`) e a desta máquina (o flag no estado da pasta privada).
 * - Ligar liga nesta máquina e, se faltar, para a pessoa. Se ele não disparava aqui, os horários de
 *   antes ficam para trás: a contagem recomeça agora (nunca dispara atrasado um horário perdido).
 * - Desligar com `machine` mexe só no flag desta máquina (não precisa da pessoa).
 * - Desligar com `person` tira o slug do arquivo da pessoa (para em todas as máquinas) e mantém os
 *   flags: religar a pessoa traz de volta as mesmas máquinas.
 */
export class ToggleService {
  constructor(
    private readonly person: PersonPort,
    private readonly people: PeoplePort,
    private readonly state: StateRepository,
    private readonly clock: ClockProvider,
  ) {}

  async execute(
    project: string,
    slug: string,
    on: boolean,
    scope: ArmScope,
  ): Promise<Result<string, AppError>> {
    if (!on && scope === 'machine') return this.disarm(project, slug);
    const person = await this.person.execute(project);
    if (!person.ok) return person;
    if (person.value === null)
      return fail({
        code: 'no-person',
        message:
          'Configure o user.name do git neste projeto: os gatilhos ligados ficam no seu arquivo em .verbo/people/.',
      });
    if (on) {
      const started = this.start(project, slug, person.value);
      if (!started.ok) return started;
    }
    const changed = this.people.arm(project, person.value, slug, on);
    return changed.ok ? ok(slug) : changed;
  }

  /** Desliga só nesta máquina: o flag (sem entrada, ela nasce com a contagem de agora). */
  private disarm(project: string, slug: string): Result<string, AppError> {
    const now = this.clock.now();
    if (!now.ok) return now;
    const armed = this.state.arm(project, slug, false, now.value);
    return armed.ok ? ok(slug) : armed;
  }

  /** Ao ligar: se ele não disparava aqui (a pessoa ou a máquina desligada), recomeça a contagem. */
  private start(project: string, slug: string, person: string): Result<string, AppError> {
    const listed = this.people.armed(project, person);
    if (!listed.ok) return listed;
    const machine = this.state.read(project, slug);
    if (!machine.ok) return machine;
    const firing = listed.value.includes(slug) && machine.value?.armed === true;
    return firing ? ok(slug) : this.restart(project, slug);
  }

  /** Os horários até agora contam como tratados, e o gatilho fica ligado nesta máquina. */
  private restart(project: string, slug: string): Result<string, AppError> {
    const now = this.clock.now();
    if (!now.ok) return now;
    const handled = this.state.handle(project, slug, now.value);
    if (!handled.ok) return handled;
    const armed = this.state.arm(project, slug, true, now.value);
    return armed.ok ? ok(slug) : armed;
  }
}
