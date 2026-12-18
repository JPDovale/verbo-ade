import type { BackgroundToolsService } from './services/background-tools.service';
import type { CloseService } from './services/close.service';
import type { GateService } from './services/gate.service';

/** O portão da fila de comandos que cada turno recebe. */
export type GatePort = Pick<GateService, 'execute'>;

/** As ferramentas de comandos em background de um chat (`background_start`, `_output`, `_stop`). */
export type BackgroundToolsPort = Pick<BackgroundToolsService, 'execute'>;

/** Encerra os comandos em background dos chats que saem (arquivados ou apagados). */
export type ClosePort = Pick<CloseService, 'execute'>;
