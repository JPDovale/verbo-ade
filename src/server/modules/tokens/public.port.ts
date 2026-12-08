import type { RecordService } from './services/record.service';

/** Quem grava o consumo de cada turno no uso desta máquina. */
export type TokensPort = Pick<RecordService, 'execute'>;
