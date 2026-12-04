import type { Health, HealthService } from './health.service';
import type { Look, LookService } from './look.service';

/** Um sandbox como está agora e a saúde de cada porta conferida (nenhuma, parado ou na fila). */
export interface Glance {
  readonly look: Look;
  readonly health: readonly Health[];
}

/**
 * O sandbox de uma pasta como está agora (como o `LookService` o vê, o que conta como uso) e, subindo
 * ou no ar, cada porta conferida na hora: se responde. `null` quando a pasta não é de sandbox nenhum.
 */
export class GlanceService {
  constructor(
    private readonly look: LookService,
    private readonly health: HealthService,
  ) {}

  async execute(path: string): Promise<Glance | null> {
    const look = this.look.execute(path);
    if (look === null) return null;
    const { id, status } = look.sandbox;
    if (status !== 'starting' && status !== 'running') return { look, health: [] };
    const probed = await this.health.execute(id);
    return { look, health: probed.ok ? probed.value : [] };
  }
}
