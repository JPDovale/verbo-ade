import type { Subscribe } from './bridge';

type Listener = (data: never) => void;

/**
 * Quem ouve cada canal de evento: `subscribe` é o que a ponte expõe em `on`, e `emit` reparte o que
 * chegou (já validado) a quem ouve aquele canal. O preload tem um; uma spec monta outro para empurrar
 * os eventos.
 */
export class Bus {
  private readonly listeners = new Map<string, Set<Listener>>();

  readonly subscribe: Subscribe = (channel, listener) => {
    const set = this.listeners.get(channel) ?? new Set<Listener>();
    set.add(listener);
    this.listeners.set(channel, set);
    return () => {
      set.delete(listener);
      if (set.size === 0) this.listeners.delete(channel);
    };
  };

  emit(channel: string, data: unknown): void {
    this.listeners.get(channel)?.forEach((listener) => listener(data as never));
  }
}
