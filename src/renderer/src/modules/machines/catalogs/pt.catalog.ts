import type { Wording } from './en.catalog';

export const ptCatalog: Wording = {
  intro:
    'As máquinas ligadas a este app: esta e as remotas, cada uma com o servidor do Verbo rodando nela. As remotas são alcançadas por ssh.',
  thisMachine: 'Esta máquina',
  serverVersion: (version) => `Servidor ${version}`,
  noRemotes: 'Nenhuma máquina remota ligada ainda.',
  unavailable: 'Só dá para ligar máquinas pelo app instalado.',
  addMachine: 'Adicionar máquina',
  reconnect: 'Reconectar',
  remove: (name) => `Remover ${name}`,
  removeHint: (name) => `Tirar ${name} da lista? O servidor de lá continua rodando.`,
  removeConfirm: 'Remover',
  cancel: 'Cancelar',
  advice: {
    connecting: 'Tentando conectar…',
    offline:
      'A máquina não respondeu. A conexão é tentada de novo sozinha; confira a rede e o endereço.',
    untrusted:
      'A chave desta máquina não é conhecida por este app, ou mudou. Confira a chave para voltar a conectar.',
    unauthorized:
      'O ssh não aceitou nenhuma chave deste aparelho. Ponha a sua chave pública lá (ssh-copy-id) e reconecte.',
    missing: 'O servidor do Verbo não está instalado lá. Instale e reconecte.',
    stopped:
      'O servidor está instalado lá, mas não está rodando. A conexão é tentada de novo sozinha; suba com systemctl --user start verbo-ade.',
    incompatible:
      'O servidor de lá fala outra versão do protocolo. Atualize o de lá, ou este app, e reconecte.',
  },
  linkTitle: 'Adicionar máquina',
  requirement:
    'A máquina precisa ter o servidor do Verbo instalado e rodando, e aceitar a sua chave de ssh (sem senha).',
  fields: { name: 'Nome', host: 'Host', user: 'Usuário', port: 'Porta' },
  fieldHints: {
    name: 'Como ela aparece no app.',
    host: 'O nome, o IP ou o apelido do ~/.ssh/config.',
    user: 'Opcional: vazio, o que o ssh usa.',
    port: 'Opcional: vazia, a que o ssh usa.',
  },
  fieldProblems: {
    name: 'Use um nome de até 40 caracteres.',
    host: 'Use só letras, dígitos, ponto, dois-pontos, sublinhado e hífen, sem começar com hífen.',
    user: 'Use o usuário do ssh, sem espaços.',
    port: 'Use uma porta de 1 a 65535.',
  },
  test: 'Testar',
  testing: (address) => `Testando ${address} pelo ssh…`,
  testAgain: 'Testar de novo',
  editAddress: 'Mudar o endereço',
  ready: (name, version) => `O servidor respondeu: ${name}, versão ${version}.`,
  readyUnknown: 'O servidor respondeu.',
  add: 'Adicionar',
  outcomes: {
    offline: {
      title: 'A máquina não respondeu',
      hint: 'Confira o endereço, a porta e a rede, e teste de novo.',
    },
    untrusted: {
      title: 'Confira a chave desta máquina',
      hint: 'Este app ainda não conhece a chave dela.',
    },
    unauthorized: {
      title: 'O ssh não aceitou nenhuma chave deste aparelho',
      hint: 'Ponha a sua chave pública na máquina e teste de novo:',
    },
    missing: {
      title: 'O servidor do Verbo não está instalado lá',
      hint: 'Na máquina, baixe o pacote do servidor, extraia e rode o instalador:',
    },
    stopped: {
      title: 'O servidor está instalado, mas não está rodando',
      hint: 'Na máquina, suba o servidor e teste de novo:',
    },
    incompatible: {
      title: 'O servidor de lá fala outra versão',
      hint: 'Atualize o servidor da máquina, ou este app, para os dois falarem a mesma versão.',
    },
  },
  keyShown: 'A máquina apresenta a chave com esta impressão digital:',
  keyCompare:
    'Antes de confiar, rode este comando na própria máquina e veja se a impressão digital é a mesma:',
  keysCommand: (file) => `ssh-keygen -lf ${file}`,
  keysCommandAny: 'for f in /etc/ssh/ssh_host_*_key.pub; do ssh-keygen -lf "$f"; done',
  trust: 'Confiar nesta máquina',
  trustRefused: 'A máquina apresentou outra chave agora, então nada foi guardado. Teste de novo.',
  trustErrors: {
    'host-key-changed':
      'A chave da máquina mudou entre o teste e agora, então nada foi guardado. Teste de novo.',
    unreachable:
      'A máquina não respondeu quando a chave foi lida de novo. Confira a rede e tente de novo.',
    'unreadable-keys':
      'Não deu para ler a chave da máquina daqui. Conecte uma vez pelo terminal e teste de novo.',
    'trust-failed': 'Não deu para guardar a chave neste aparelho.',
  },
  keyChangedTitle: 'A chave desta máquina mudou',
  keyChanged:
    'A chave desta máquina MUDOU desde a última vez. Ela pode ter sido reinstalada, ou alguém pode estar no meio do caminho. Nada é aceito por aqui: confirme o que houve e, se a chave nova é mesmo a dela, tire a antiga de onde ela está guardada: o known_hosts do app (na pasta privada do Verbo) ou o seu ~/.ssh/known_hosts. Depois teste de novo.',
  checkKey: 'Conferir a chave',
  checkTitle: (name) => `Conferir a chave de ${name}`,
  checkGone: 'Esta máquina não está mais na lista.',
  keysUnread:
    'Não deu para ler as chaves daqui. Conecte uma vez pelo terminal, confira a chave lá, e teste de novo:',
  connectOnce: (address) => `ssh ${address}`,
  copyKey: (address) => `ssh-copy-id ${address}`,
  releases: 'Baixar o pacote na página de releases',
  releasesPage: 'https://github.com/JPDovale/verbo-ade/releases',
  install: 'tar -xzf verbo-ade-server-<versão>-linux-x64.tar.gz\ncd verbo-ade-server\n./install.sh',
  startServer: 'systemctl --user start verbo-ade',
  startByApp: 'Se a máquina tem o app do Verbo instalado, basta abrir o app nela.',
  outdated: (there, here) =>
    `O servidor de lá é da versão ${there}; o desta máquina, da ${here}. Para atualizar o de lá, instale o pacote novo nela:`,
  downTitle: (name) => `Sem conexão com ${name}`,
  backHome: 'Voltar para esta máquina',
  openMachines: 'Abrir Configurações → Máquinas',
  copyCommand: 'Copiar o comando',
  sync: {
    current: 'Em dia com este app',
    syncing: (version) => `Instalando a versão ${version}…`,
    downloading: (version, done) =>
      done === null ? `Baixando a versão ${version}…` : `Baixando a versão ${version}: ${done}`,
    waiting: (version) =>
      `A versão ${version} está instalada: o servidor de lá reinicia quando os turnos dele acabarem.`,
    failed: (version) => `O servidor de lá não ficou na versão ${version}.`,
  },
  syncReasons: {
    'not-found': 'A release dessa versão não tem o pacote do servidor.',
    'download-failed': 'O download do pacote falhou.',
    'checksum-mismatch':
      'O pacote baixado não confere com o SHA-256 da release: nada foi instalado.',
    'install-failed': 'A instalação não terminou: o servidor de lá segue na versão dele.',
    'upgrade-busy': 'O servidor de lá já está mudando para outra versão, pedida por outro app.',
    development:
      'Este app é o de desenvolvimento: ele não muda a versão do servidor de outra máquina.',
    app: 'O servidor de lá é o de um app do Verbo: ele segue o app dele.',
  },
  syncOther: 'O servidor de lá não atendeu o pedido.',
  contested: (there) =>
    `Outro app pôs o servidor de lá na versão ${there} depois de este app tê-lo posto na dele.`,
  retry: 'Tentar de novo',
  syncTitle: (name) => `${name} não está na versão deste app`,
};
