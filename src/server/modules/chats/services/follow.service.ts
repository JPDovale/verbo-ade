import type { TurnsRepository } from '../repositories/turns.repository';
import type { StopService } from './stop.service';

/**
 * O turno do `follower` passa a parar junto com o do `leader` (se este já parou, para na hora);
 * `false` quando o `leader` não tem turno rodando.
 */
export class FollowService {
  constructor(
    private readonly turns: TurnsRepository,
    private readonly stop: StopService,
  ) {}

  execute(leader: string, follower: string): boolean {
    if (!this.turns.follow(leader, follower)) return false;
    if (this.turns.stopped(leader)) this.stop.execute(follower);
    return true;
  }
}
