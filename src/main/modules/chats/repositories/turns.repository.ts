/** Um turno rodando: como interrompê-lo, quando o provedor já entregou. */
interface Running {
  stop: (() => void) | undefined;
  stopped: boolean;
}

/** Os turnos em andamento, por chat. Só na memória: um turno não sobrevive ao app. */
export class TurnsRepository {
  private readonly running = new Map<string, Running>();

  /** Marca o chat como ocupado; `false` quando ele já tem um turno rodando. */
  start(chat: string): boolean {
    if (this.running.has(chat)) return false;
    this.running.set(chat, { stop: undefined, stopped: false });
    return true;
  }

  /** Guarda como interromper o turno; se já pediram para parar, para na hora. */
  bind(chat: string, stop: () => void): void {
    const turn = this.running.get(chat);
    if (!turn) return;
    turn.stop = stop;
    if (turn.stopped) stop();
  }

  /** Pede para o turno parar; `false` quando nenhum está rodando. */
  stop(chat: string): boolean {
    const turn = this.running.get(chat);
    if (!turn) return false;
    turn.stopped = true;
    turn.stop?.();
    return true;
  }

  isRunning(chat: string): boolean {
    return this.running.has(chat);
  }

  finish(chat: string): void {
    this.running.delete(chat);
  }
}
