import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Sandbox, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { CompanionsService } from './companions.service';
import type { ReserveService } from './reserve.service';
import type { StartService } from './start.service';
import type { ViewService } from './view.service';

/**
 * Sobe a aplicação de um sandbox e, num projeto que é um contexto de várias pastas, a de cada pasta
 * no mesmo lugar (os sandboxes companheiros). Todos reservam as portas antes de qualquer um subir:
 * cada um sobe com as portas dos outros no ambiente. Cada repositório sobe pela receita dele; o
 * principal sem receita (só a estrutura) sobe só as pastas. O que acontece com cada companheiro fica
 * no estado dele; a resposta é a do sandbox pedido. Sem quem ache os companheiros, sobe só ele.
 */
export class GatherService {
  constructor(
    private readonly start: StartService,
    private readonly view: ViewService,
    private readonly companions?: CompanionsService,
    private readonly reserve?: ReserveService,
  ) {}

  execute(id: string): Promise<Result<Sandbox, AppError>> {
    // Sem quem ache os companheiros, a mesma subida (e na mesma volta) de um sandbox sozinho.
    return this.companions === undefined
      ? this.start.execute(id)
      : this.together(id, this.companions);
  }

  private async together(
    id: string,
    companions: CompanionsService,
  ): Promise<Result<Sandbox, AppError>> {
    const group = await companions.execute(id);
    if (!group.ok || group.value.companions.length === 0) return await this.start.execute(id);
    const others = group.value.companions.map((companion) => companion.id);
    for (const part of [id, ...others]) await this.reserve?.execute(part);
    const started = [];
    for (const part of others) started.push(await this.start.execute(part));
    const own = await this.start.execute(id);
    return this.answer(
      own,
      group.value.leader,
      started.some((part) => part.ok),
    );
  }

  /** A resposta: a do sandbox pedido; sem receita, mas com alguma pasta no ar, ele como está. */
  private answer(
    own: Result<Sandbox, AppError>,
    leader: SandboxRecord,
    some: boolean,
  ): Result<Sandbox, AppError> {
    if (own.ok || own.error.code !== 'no-recipe' || !some) return own;
    return ok(this.view.execute(leader));
  }
}
