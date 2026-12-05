import { agentsContract } from '../contracts/agents.contract';
import { browserContract } from '../contracts/browser.contract';
import { chatsContract } from '../contracts/chats.contract';
import { codeHostContract } from '../contracts/code-host.contract';
import { commandsContract } from '../contracts/commands.contract';
import { connectionsContract } from '../contracts/connections.contract';
import { hostContract } from '../contracts/host.contract';
import { machineContract } from '../contracts/machine.contract';
import { metricsContract } from '../contracts/metrics.contract';
import { projectsContract } from '../contracts/projects.contract';
import { roomsContract } from '../contracts/rooms.contract';
import { sandboxesContract } from '../contracts/sandboxes.contract';
import { settingsContract } from '../contracts/settings.contract';
import { systemContract } from '../contracts/system.contract';
import { terminalsContract } from '../contracts/terminals.contract';
import { testsContract } from '../contracts/tests.contract';
import { triggersContract } from '../contracts/triggers.contract';
import { updatesContract } from '../contracts/updates.contract';
import { windowContract } from '../contracts/window.contract';
import type { BridgeOf } from '../kernel/bridge';

/** Todos os contratos expostos ao renderer, por módulo. */
export const verboContracts = {
  agents: agentsContract,
  browser: browserContract,
  chats: chatsContract,
  codeHost: codeHostContract,
  commands: commandsContract,
  connections: connectionsContract,
  host: hostContract,
  machine: machineContract,
  metrics: metricsContract,
  projects: projectsContract,
  rooms: roomsContract,
  sandboxes: sandboxesContract,
  settings: settingsContract,
  system: systemContract,
  terminals: terminalsContract,
  tests: testsContract,
  triggers: triggersContract,
  updates: updatesContract,
  window: windowContract,
};

export type VerboBridge = BridgeOf<typeof verboContracts>;
