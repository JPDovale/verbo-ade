import type { BackgroundRepository } from '../repositories/background.repository';

/**
 * Encerra os comandos em background dos chats que saem (arquivados ou apagados) ou, sem eles, de
 * todos (o servidor parando): os que rodam são parados (o grupo de processos inteiro), e todos somem
 * da lista. Os pedidos de parar saem na hora; a promessa termina quando todos pararam, com quantos
 * rodavam.
 */
export class CloseService {
  constructor(private readonly background: BackgroundRepository) {}

  async execute(chats?: readonly string[]): Promise<number> {
    const ids = this.background.ids(chats);
    const stopping = ids.flatMap((id) => {
      const process = this.background.running(id);
      return process === undefined ? [] : [process.stop()];
    });
    for (const id of ids) this.background.forget(id);
    await Promise.allSettled(stopping);
    return stopping.length;
  }
}
