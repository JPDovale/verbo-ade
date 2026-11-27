import { agentsContract } from '../contracts/agents.contract';
import { connectionsContract } from '../contracts/connections.contract';
import { roomsContract } from '../contracts/rooms.contract';
import { settingsContract } from '../contracts/settings.contract';
import { systemContract } from '../contracts/system.contract';
import { windowContract } from '../contracts/window.contract';
import type { BridgeOf } from '../kernel/bridge';

/** Todos os contratos expostos ao renderer, por módulo. */
export const imagoContracts = {
  agents: agentsContract,
  connections: connectionsContract,
  rooms: roomsContract,
  settings: settingsContract,
  system: systemContract,
  window: windowContract,
};

export type ImagoBridge = BridgeOf<typeof imagoContracts>;
