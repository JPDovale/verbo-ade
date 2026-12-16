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
      'A chave desta máquina não é conhecida, ou mudou. Remova e adicione de novo para conferir a chave.',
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
      hint: 'Este aparelho nunca se conectou a ela.',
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
  keysHint: 'Compare estas impressões digitais com as da máquina. Para ver as de lá, rode nela:',
  keysCommand: 'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub',
  trust: 'Confiar nesta máquina',
  trustRefused: 'A máquina apresentou outra chave agora, então nada foi guardado. Teste de novo.',
  keyChanged:
    'A chave desta máquina MUDOU desde a última vez. Ela pode ter sido reinstalada, ou alguém pode estar no meio do caminho. Nada é aceito por aqui: confirme o que houve e acerte o known_hosts à mão.',
  keysUnread:
    'Não deu para ler as chaves daqui. Conecte uma vez pelo terminal, confira a chave lá, e teste de novo:',
  connectOnce: (address) => `ssh ${address}`,
  copyKey: (address) => `ssh-copy-id ${address}`,
  releases: 'Página de releases',
  releasesPage: 'https://github.com/JPDovale/verbo-ade/releases',
  install: 'tar -xzf verbo-ade-server-<versão>-linux-x64.tar.gz\ncd verbo-ade-server\n./install.sh',
  startServer: 'systemctl --user start verbo-ade',
  copyCommand: 'Copiar o comando',
};
