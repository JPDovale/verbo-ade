import type { LinkState } from '../../../../../shared/schemas/host.schema';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da página Máquinas: os servidores conhecidos, o servidor em uso e as máquinas pareadas. */
export interface MachineWording {
  readonly servers: string;
  readonly serversHint: string;
  /** O servidor desta máquina (o que não tem endereço). */
  readonly thisMachine: string;
  readonly states: Readonly<Record<LinkState, string>>;
  /** O servidor que a interface usa agora. */
  readonly inUse: string;
  /** Trocar para um servidor. */
  readonly use: string;
  readonly version: (version: string) => string;
  readonly addRemote: string;
  readonly name: string;
  readonly address: string;
  readonly code: string;
  readonly add: string;
  readonly cancel: string;
  readonly current: string;
  readonly busy: string;
  readonly idle: string;
  readonly network: string;
  readonly networkOff: string;
  readonly networkOn: (address: string) => string;
  readonly host: string;
  readonly port: string;
  readonly turnOn: string;
  readonly turnOff: string;
  readonly apply: string;
  readonly badPort: string;
  readonly pair: string;
  readonly pairHint: string;
  readonly newCode: string;
  /** Por quanto tempo o código vale (e que vale uma vez só). */
  readonly validFor: (minutes: number) => string;
  readonly devices: string;
  readonly noDevices: string;
  /** Quando a máquina foi pareada (a data, AAAA-MM-DD). */
  readonly pairedOn: (date: string) => string;
  readonly revoke: string;
}

const EN: MachineWording = {
  servers: 'Servers',
  serversHint:
    'The app talks to one server at a time. Agents keep running there when the app is closed.',
  thisMachine: 'This machine',
  states: {
    connected: 'Connected',
    connecting: 'Connecting',
    offline: 'Offline',
    refused: 'Refused',
  },
  inUse: 'In use',
  use: 'Use',
  version: (version) => `Version ${version}`,
  addRemote: 'Add a remote server',
  name: 'Name',
  address: 'Address (ws://host:port)',
  code: 'Pairing code',
  add: 'Add',
  cancel: 'Cancel',
  current: 'Server in use',
  busy: 'Running a turn',
  idle: 'Idle',
  network: 'Network access',
  networkOff: 'Off: only this machine connects.',
  networkOn: (address) => `On at ${address}: paired machines connect here.`,
  host: 'Host',
  port: 'Port',
  turnOn: 'Turn on',
  turnOff: 'Turn off',
  apply: 'Apply',
  badPort: 'The port is a number from 1 to 65535.',
  pair: 'Pair a machine',
  pairHint: "Type the code on the other machine, with this server's address.",
  newCode: 'New code',
  validFor: (minutes) => `Valid once, for ${String(minutes)} min.`,
  devices: 'Paired machines',
  noDevices: 'No machine paired yet.',
  pairedOn: (date) => `Paired on ${date}`,
  revoke: 'Revoke',
};

const PT: MachineWording = {
  servers: 'Servidores',
  serversHint:
    'O app fala com um servidor por vez. Os agentes seguem rodando nele com o app fechado.',
  thisMachine: 'Esta máquina',
  states: {
    connected: 'Conectado',
    connecting: 'Conectando',
    offline: 'Fora do ar',
    refused: 'Recusado',
  },
  inUse: 'Em uso',
  use: 'Usar',
  version: (version) => `Versão ${version}`,
  addRemote: 'Adicionar um servidor remoto',
  name: 'Nome',
  address: 'Endereço (ws://host:porta)',
  code: 'Código de pareamento',
  add: 'Adicionar',
  cancel: 'Cancelar',
  current: 'Servidor em uso',
  busy: 'Rodando um turno',
  idle: 'Livre',
  network: 'Acesso pela rede',
  networkOff: 'Desligado: só esta máquina se conecta.',
  networkOn: (address) => `Ligado em ${address}: as máquinas pareadas se conectam aqui.`,
  host: 'Host',
  port: 'Porta',
  turnOn: 'Ligar',
  turnOff: 'Desligar',
  apply: 'Aplicar',
  badPort: 'A porta é um número de 1 a 65535.',
  pair: 'Parear uma máquina',
  pairHint: 'Digite o código na outra máquina, com o endereço deste servidor.',
  newCode: 'Novo código',
  validFor: (minutes) => `Vale uma vez, por ${String(minutes)} min.`,
  devices: 'Máquinas pareadas',
  noDevices: 'Nenhuma máquina pareada ainda.',
  pairedOn: (date) => `Pareada em ${date}`,
  revoke: 'Revogar',
};

const WORDINGS: Readonly<Record<Language, MachineWording>> = { en: EN, pt: PT };

/** Os textos da página Máquinas, no idioma da interface (o mesmo do useText). */
export function useMachineWording(): MachineWording {
  return WORDINGS[useText().locale];
}
