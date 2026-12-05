import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { PeopleRepository } from '../../projects/repositories/people.repository';
import type { PersonService } from '../../projects/services/person.service';
import type { StateRepository } from '../repositories/state.repository';

/**
 * Liga (ou desliga) um slug de gatilho para a pessoa, no arquivo dela em `.verbo/people/`. Ao ligar
 * um que estava desligado, os horários de antes ficam para trás: a contagem recomeça agora.
 */
export class ToggleService {
  constructor(
    private readonly person: PersonService,
    private readonly people: PeopleRepository,
    private readonly state: StateRepository,
    private readonly clock: ClockProvider,
  ) {}

  async execute(project: string, slug: string, on: boolean): Promise<Result<string, AppError>> {
    const person = await this.person.execute(project);
    if (!person.ok) return person;
    if (person.value === null)
      return fail({
        code: 'no-person',
        message:
          'Configure o user.name do git neste projeto: os gatilhos ligados ficam no seu arquivo em .verbo/people/.',
      });
    const armed = this.people.armed(project, person.value);
    if (!armed.ok) return armed;
    if (on && !armed.value.includes(slug)) {
      const restarted = this.restart(project, slug);
      if (!restarted.ok) return restarted;
    }
    const changed = this.people.arm(project, person.value, slug, on);
    return changed.ok ? ok(slug) : changed;
  }

  /** Os horários até agora contam como tratados. */
  private restart(project: string, slug: string): Result<string, AppError> {
    const now = this.clock.now();
    if (!now.ok) return now;
    const handled = this.state.handle(project, slug, now.value);
    return handled.ok ? ok(slug) : handled;
  }
}
