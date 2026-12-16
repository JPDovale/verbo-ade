import type { RemoteProbe, RemoteState } from '../../../../../shared/schemas/remote.schema';

/** Um resultado do teste de um endereço que não é o de pronto. */
type Unready = Exclude<RemoteProbe['outcome'], 'ready'>;

/** Os campos do endereço de uma máquina. */
type Field = 'name' | 'host' | 'user' | 'port';

/** Os textos das máquinas: a página das Configurações e o fluxo de ligar uma. */
export interface Wording {
  /** A frase do topo da página. */
  readonly intro: string;
  /** A linha desta máquina (a do app), sempre a primeira. */
  readonly thisMachine: string;
  /** Quem respondeu numa máquina: a versão do servidor do Verbo de lá. */
  readonly serverVersion: (version: string) => string;
  /** A lista ainda sem nenhuma máquina remota. */
  readonly noRemotes: string;
  /** Sem o processo principal dizer as máquinas (o modo web): não dá para ligar uma por aqui. */
  readonly unavailable: string;
  readonly addMachine: string;
  readonly reconnect: string;
  readonly remove: (name: string) => string;
  /** A confirmação de tirar uma máquina, na própria linha, e o botão que tira. */
  readonly removeHint: (name: string) => string;
  readonly removeConfirm: string;
  readonly cancel: string;
  /** O que fazer em cada estado de uma máquina ligada (conectada, nada a fazer). */
  readonly advice: Readonly<Record<Exclude<RemoteState, 'connected'>, string>>;
  /** O cabeçalho da janela de ligar uma máquina. */
  readonly linkTitle: string;
  /** O pré-requisito, no passo do endereço. */
  readonly requirement: string;
  readonly fields: Readonly<Record<Field, string>>;
  /** A dica embaixo de cada campo. */
  readonly fieldHints: Readonly<Record<Field, string>>;
  /** O que dizer de um campo preenchido que os schemas recusam. */
  readonly fieldProblems: Readonly<Record<Field, string>>;
  readonly test: string;
  readonly testing: (address: string) => string;
  readonly testAgain: string;
  /** Volta ao passo do endereço, com o que foi digitado. */
  readonly editAddress: string;
  /** O servidor respondeu: quem é (o nome e a versão) e o botão que liga a máquina. */
  readonly ready: (name: string, version: string) => string;
  readonly readyUnknown: string;
  readonly add: string;
  /** O título de cada resultado que não é o de pronto, e o que fazer. */
  readonly outcomes: Readonly<Record<Unready, { readonly title: string; readonly hint: string }>>;
  /** A chave ainda não conferida: o pedido de conferir, o comando para ver a de lá e o botão. */
  readonly keysHint: string;
  readonly keysCommand: string;
  readonly trust: string;
  /** A máquina apresentou outra chave na hora de confiar: nada foi guardado. */
  readonly trustRefused: string;
  /** A chave mudou desde a última vez: nada é aceito por aqui. */
  readonly keyChanged: string;
  /** Não deu para ler as chaves daqui (atrás de um salto): conectar uma vez pelo terminal. */
  readonly keysUnread: string;
  readonly connectOnce: (address: string) => string;
  /** Como pôr a chave deste aparelho na máquina. */
  readonly copyKey: (address: string) => string;
  /** Como instalar o servidor na máquina: a página dos pacotes e os comandos, um por linha. */
  readonly releases: string;
  readonly releasesPage: string;
  readonly install: string;
  /** Como subir o servidor que está instalado e parado. */
  readonly startServer: string;
  /** O nome do botão de copiar um comando. */
  readonly copyCommand: string;
}

export const enCatalog: Wording = {
  intro:
    'The machines linked to this app: this one and the remote ones, each running the Verbo server. The remote ones are reached over ssh.',
  thisMachine: 'This machine',
  serverVersion: (version) => `Server ${version}`,
  noRemotes: 'No remote machine linked yet.',
  unavailable: 'Machines can only be linked from the desktop app.',
  addMachine: 'Add a machine',
  reconnect: 'Reconnect',
  remove: (name) => `Remove ${name}`,
  removeHint: (name) => `Take ${name} off the list? The server there keeps running.`,
  removeConfirm: 'Remove',
  cancel: 'Cancel',
  advice: {
    connecting: 'Trying to connect…',
    offline:
      'The machine did not answer. It is tried again on its own; check the network and the address.',
    untrusted:
      'The key of this machine is not known, or changed. Remove it and add it again to check the key.',
    unauthorized:
      'ssh accepted no key of this device. Put your public key there (ssh-copy-id) and reconnect.',
    missing: 'The Verbo server is not installed there. Install it and reconnect.',
    stopped:
      'The server is installed there, but not running. It is tried again on its own; start it with systemctl --user start verbo-ade.',
    incompatible:
      'The server there speaks another version of the protocol. Update it, or this app, and reconnect.',
  },
  linkTitle: 'Add a machine',
  requirement:
    'The machine needs the Verbo server installed and running, and has to accept your ssh key (no password).',
  fields: { name: 'Name', host: 'Host', user: 'User', port: 'Port' },
  fieldHints: {
    name: 'How it shows in the app.',
    host: 'The name, the IP or the alias from ~/.ssh/config.',
    user: 'Optional: empty, the one ssh uses.',
    port: 'Optional: empty, the one ssh uses.',
  },
  fieldProblems: {
    name: 'Use a name of up to 40 characters.',
    host: 'Use only letters, digits, dots, colons, underscores and hyphens, not starting with a hyphen.',
    user: 'Use the ssh user, with no spaces.',
    port: 'Use a port from 1 to 65535.',
  },
  test: 'Test',
  testing: (address) => `Testing ${address} over ssh…`,
  testAgain: 'Test again',
  editAddress: 'Change the address',
  ready: (name, version) => `The server answered: ${name}, version ${version}.`,
  readyUnknown: 'The server answered.',
  add: 'Add',
  outcomes: {
    offline: {
      title: 'The machine did not answer',
      hint: 'Check the address, the port and the network, and test again.',
    },
    untrusted: {
      title: 'Check the key of this machine',
      hint: 'This device has never connected to it.',
    },
    unauthorized: {
      title: 'ssh accepted no key of this device',
      hint: 'Put your public key on the machine and test again:',
    },
    missing: {
      title: 'The Verbo server is not installed there',
      hint: 'On the machine, download the server package, extract it and run the installer:',
    },
    stopped: {
      title: 'The server is installed, but not running',
      hint: 'On the machine, start it and test again:',
    },
    incompatible: {
      title: 'The server there speaks another version',
      hint: 'Update the server on the machine, or this app, so the two speak the same version.',
    },
  },
  keysHint:
    'Compare these fingerprints with the ones of the machine. To see them there, run this on it:',
  keysCommand: 'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub',
  trust: 'Trust this machine',
  trustRefused: 'The machine showed another key just now, so nothing was saved. Test again.',
  keyChanged:
    'The key of this machine CHANGED since the last time. It may have been reinstalled, or someone may be in the middle. Nothing is accepted from here: confirm what happened and fix the known_hosts by hand.',
  keysUnread:
    'The keys could not be read from here. Connect once from the terminal, check the key there, and test again:',
  connectOnce: (address) => `ssh ${address}`,
  copyKey: (address) => `ssh-copy-id ${address}`,
  releases: 'Releases page',
  releasesPage: 'https://github.com/JPDovale/verbo-ade/releases',
  install:
    'tar -xzf verbo-ade-server-<version>-linux-x64.tar.gz\ncd verbo-ade-server\n./install.sh',
  startServer: 'systemctl --user start verbo-ade',
  copyCommand: 'Copy the command',
};
