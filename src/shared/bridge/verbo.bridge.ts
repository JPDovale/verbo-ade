import { agentsContract } from '../contracts/agents.contract';
import { chatsContract } from '../contracts/chats.contract';
import { connectionsContract } from '../contracts/connections.contract';
import { devicesContract } from '../contracts/devices.contract';
import { hostContract } from '../contracts/host.contract';
import { projectsContract } from '../contracts/projects.contract';
import { roomsContract } from '../contracts/rooms.contract';
import { serversContract } from '../contracts/servers.contract';
import { settingsContract } from '../contracts/settings.contract';
import { systemContract } from '../contracts/system.contract';
import { windowContract } from '../contracts/window.contract';
import type { BridgeOf } from '../kernel/bridge';

/** Todos os contratos expostos ao renderer, por módulo. */
export const verboContracts = {
  agents: agentsContract,
  chats: chatsContract,
  connections: connectionsContract,
  devices: devicesContract,
  host: hostContract,
  projects: projectsContract,
  rooms: roomsContract,
  servers: serversContract,
  settings: settingsContract,
  system: systemContract,
  window: windowContract,
};

export type VerboBridge = BridgeOf<typeof verboContracts>;
