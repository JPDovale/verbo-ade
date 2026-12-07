/**
 * Uma fila que se lê aos poucos (`for await`): o que entra sai na ordem, e a leitura espera o
 * próximo enquanto ela está aberta. Fechada, nada mais entra, e a leitura acaba quando a fila esvazia.
 */
export class Inbox<T> {
  private readonly queued: T[] = [];
  private wake: (() => void) | undefined;
  private closed = false;

  constructor(...first: readonly T[]) {
    this.queued.push(...first);
  }

  /** Põe na fila; `false` depois de fechada. */
  push(item: T): boolean {
    if (this.closed) return false;
    this.queued.push(item);
    this.wake?.();
    return true;
  }

  close(): void {
    this.closed = true;
    this.wake?.();
  }

  async *items(): AsyncGenerator<T> {
    for (;;) {
      const next = this.queued.shift();
      if (next !== undefined) {
        yield next;
        continue;
      }
      if (this.closed) return;
      await new Promise<void>((resolve) => {
        this.wake = resolve;
      });
    }
  }
}
