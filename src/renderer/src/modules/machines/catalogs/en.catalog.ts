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
  /**
   * A chave ainda não conferida, na ordem em que a pessoa confere: a que a máquina apresenta, o
   * pedido de comparar com a de lá, o comando para vê-la (o do arquivo da chave daquele tipo; sem
   * saber o arquivo, o que mostra todas) e o botão.
   */
  readonly keyShown: string;
  readonly keyCompare: string;
  readonly keysCommand: (file: string) => string;
  readonly keysCommandAny: string;
  readonly trust: string;
  /** A máquina apresentou outra chave na hora de confiar: nada foi guardado. */
  readonly trustRefused: string;
  /** Por que confiar na chave não deu, pelo código do erro. */
  readonly trustErrors: Readonly<
    Record<'host-key-changed' | 'unreachable' | 'unreadable-keys' | 'trust-failed', string>
  >;
  /** A chave mudou desde a última vez: o título, e o aviso de que nada é aceito por aqui e onde a antiga pode estar. */
  readonly keyChangedTitle: string;
  readonly keyChanged: string;
  /** Uma máquina já ligada cuja chave precisa ser conferida: a ação na linha dela e o título da janela. */
  readonly checkKey: string;
  readonly checkTitle: (name: string) => string;
  /** A máquina a conferir não está mais na lista. */
  readonly checkGone: string;
  /** Não deu para ler as chaves daqui (atrás de um salto): conectar uma vez pelo terminal. */
  readonly keysUnread: string;
  readonly connectOnce: (address: string) => string;
  /** Como pôr a chave deste aparelho na máquina. */
  readonly copyKey: (address: string) => string;
  /** Como instalar o servidor na máquina: a página dos pacotes e os comandos, um por linha. */
  readonly releases: string;
  readonly releasesPage: string;
  readonly install: string;
  /** Como subir o servidor que está instalado e parado; e que, com o app instalado lá, basta abri-lo. */
  readonly startServer: string;
  readonly startByApp: string;
  /** Uma remota com o servidor de outra versão que o desta máquina: as duas, e como atualizar o de lá. */
  readonly outdated: (there: string, here: string) => string;
  /** A máquina em foco sem conexão, no lugar das janelas: o título e as duas saídas. */
  readonly downTitle: (name: string) => string;
  readonly backHome: string;
  readonly openMachines: string;
  /** O nome do botão de copiar um comando. */
  readonly copyCommand: string;
  /**
   * Como o servidor de uma remota está com a versão deste app (`version`), numa frase: em dia,
   * instalando, baixando (com quanto já veio, quando se sabe), esperando os turnos de lá para
   * reiniciar, ou a falha (com o motivo embaixo).
   */
  readonly sync: {
    readonly current: string;
    readonly syncing: (version: string) => string;
    readonly downloading: (version: string, done: string | null) => string;
    readonly waiting: (version: string) => string;
    readonly failed: (version: string) => string;
  };
  /**
   * Por que a sincronização falhou (o código do erro), ou por que ela não acontece (`development`,
   * `app`); um motivo sem texto aqui é `syncOther`.
   */
  readonly syncReasons: Readonly<Partial<Record<string, string>>>;
  readonly syncOther: string;
  /** Outra interface trocou a versão de lá depois da sincronização desta sessão. */
  readonly contested: (there: string) => string;
  /** Pede de novo a sincronização de uma remota. */
  readonly retry: string;
  /** A máquina em foco bloqueada pela sincronização, no lugar das janelas: o título. */
  readonly syncTitle: (name: string) => string;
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
      'The key of this machine is not known to this app, or it changed. Check the key to connect again.',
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
      hint: 'This app does not know its key yet.',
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
  keyShown: 'The machine shows the key with this fingerprint:',
  keyCompare:
    'Before trusting, run this command on the machine itself and see if the fingerprint is the same:',
  keysCommand: (file) => `ssh-keygen -lf ${file}`,
  keysCommandAny: 'for f in /etc/ssh/ssh_host_*_key.pub; do ssh-keygen -lf "$f"; done',
  trust: 'Trust this machine',
  trustRefused: 'The machine showed another key just now, so nothing was saved. Test again.',
  trustErrors: {
    'host-key-changed':
      'The key of the machine changed between the test and now, so nothing was saved. Test again.',
    unreachable:
      'The machine did not answer when its key was read again. Check the network and try again.',
    'unreadable-keys':
      'The key of the machine could not be read from here. Connect once from the terminal and test again.',
    'trust-failed': 'The key could not be saved on this device.',
  },
  keyChangedTitle: 'The key of this machine changed',
  keyChanged:
    'The key of this machine CHANGED since the last time. It may have been reinstalled, or someone may be in the middle. Nothing is accepted from here: confirm what happened and, if the new key really is its own, take the old one out of where it is kept: the known_hosts of the app (in the private folder of Verbo) or your ~/.ssh/known_hosts. Then test again.',
  checkKey: 'Check the key',
  checkTitle: (name) => `Check the key of ${name}`,
  checkGone: 'This machine is no longer on the list.',
  keysUnread:
    'The keys could not be read from here. Connect once from the terminal, check the key there, and test again:',
  connectOnce: (address) => `ssh ${address}`,
  copyKey: (address) => `ssh-copy-id ${address}`,
  releases: 'Download the package from the releases page',
  releasesPage: 'https://github.com/JPDovale/verbo-ade/releases',
  install:
    'tar -xzf verbo-ade-server-<version>-linux-x64.tar.gz\ncd verbo-ade-server\n./install.sh',
  startServer: 'systemctl --user start verbo-ade',
  startByApp: 'If the machine has the Verbo app installed, opening the app there is enough.',
  outdated: (there, here) =>
    `The server there is version ${there}; the one of this machine, ${here}. To update the one there, install the new package on it:`,
  downTitle: (name) => `No connection to ${name}`,
  backHome: 'Back to this machine',
  openMachines: 'Open Settings → Machines',
  copyCommand: 'Copy the command',
  sync: {
    current: 'Up to date with this app',
    syncing: (version) => `Installing version ${version}…`,
    downloading: (version, done) =>
      done === null ? `Downloading version ${version}…` : `Downloading version ${version}: ${done}`,
    waiting: (version) =>
      `Version ${version} is installed: the server there restarts once its turns are over.`,
    failed: (version) => `The server there did not move to version ${version}.`,
  },
  syncReasons: {
    'not-found': 'The release of this version has no server package.',
    'download-failed': 'The download of the package failed.',
    'checksum-mismatch':
      'The downloaded package does not match the SHA-256 of the release: nothing was installed.',
    'install-failed':
      'The installation did not finish: the server there is still on its own version.',
    'upgrade-busy': 'The server there is already moving to another version, asked by another app.',
    development:
      'This is a development app: it does not change the version of the server of another machine.',
    app: 'The server there is the one of a Verbo app: it follows its own app.',
  },
  syncOther: 'The server there did not answer the request.',
  contested: (there) =>
    `Another app moved the server there to version ${there} after this app had brought it to its own.`,
  retry: 'Try again',
  syncTitle: (name) => `${name} is not on the version of this app`,
};
