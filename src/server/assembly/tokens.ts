import { SummaryHandler } from '../modules/tokens/handlers/summary.handler';
import { EntriesRepository } from '../modules/tokens/repositories/entries.repository';
import { RecordService } from '../modules/tokens/services/record.service';
import { SummaryService } from '../modules/tokens/services/summary.service';
import type { Assembled, Base } from './base';

/** O que o uso de tokens expõe: quem grava o consumo de cada turno (os chats). */
export interface Tokens {
  readonly record: RecordService;
}

/**
 * O uso de tokens desta máquina: cada turno com o consumo dele em `usage/tokens/AAAA-MM.jsonl`, na
 * pasta privada (nada vai para os projetos), e o resumo que as configurações mostram.
 */
export function tokens(base: Base): Assembled<Tokens> {
  const entries = new EntriesRepository(base.documents, base.transport);
  return {
    handlers: [new SummaryHandler(new SummaryService(entries, base.clock))],
    jobs: [],
    exports: { record: new RecordService(entries, base.clock) },
  };
}
