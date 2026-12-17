import { agentsContract } from '../contracts/agents.contract';
import { browserContract, browserEvents } from '../contracts/browser.contract';
import { chatsContract, chatsEvents } from '../contracts/chats.contract';
import { codeHostContract, codeHostEvents } from '../contracts/code-host.contract';
import { commandsContract, commandsEvents } from '../contracts/commands.contract';
import { connectionsContract, connectionsEvents } from '../contracts/connections.contract';
import { hostContract, hostEvents } from '../contracts/host.contract';
import { machineContract, machineEvents } from '../contracts/machine.contract';
import { projectsContract } from '../contracts/projects.contract';
import { remotesContract, remotesEvents } from '../contracts/remotes.contract';
import { roomsContract } from '../contracts/rooms.contract';
import { sandboxesContract, sandboxesEvents } from '../contracts/sandboxes.contract';
import { settingsContract } from '../contracts/settings.contract';
import { systemContract } from '../contracts/system.contract';
import { terminalsContract, terminalsEvents } from '../contracts/terminals.contract';
import { testsContract, testsEvents } from '../contracts/tests.contract';
import { tokensContract, tokensEvents } from '../contracts/tokens.contract';
import { transcriptionContract, transcriptionEvents } from '../contracts/transcription.contract';
import { triggersContract, triggersEvents } from '../contracts/triggers.contract';
import { updatesContract, updatesEvents } from '../contracts/updates.contract';
import { windowContract } from '../contracts/window.contract';
import type { BridgeOf, On } from '../kernel/bridge';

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
  projects: projectsContract,
  remotes: remotesContract,
  rooms: roomsContract,
  sandboxes: sandboxesContract,
  settings: settingsContract,
  system: systemContract,
  terminals: terminalsContract,
  tests: testsContract,
  tokens: tokensContract,
  transcription: transcriptionContract,
  triggers: triggersContract,
  updates: updatesContract,
  window: windowContract,
};

/** Todos os eventos que chegam ao renderer, por módulo (os do servidor e os do processo principal). */
export const verboEvents = {
  browser: browserEvents,
  chats: chatsEvents,
  codeHost: codeHostEvents,
  commands: commandsEvents,
  connections: connectionsEvents,
  host: hostEvents,
  machine: machineEvents,
  remotes: remotesEvents,
  sandboxes: sandboxesEvents,
  terminals: terminalsEvents,
  tests: testsEvents,
  tokens: tokensEvents,
  transcription: transcriptionEvents,
  triggers: triggersEvents,
  updates: updatesEvents,
};

/** O `window.verbo`: uma função por operação e o `on`, que assina um evento pelo canal dele. */
export type VerboBridge = BridgeOf<typeof verboContracts> & {
  readonly on: On<typeof verboEvents>;
};
