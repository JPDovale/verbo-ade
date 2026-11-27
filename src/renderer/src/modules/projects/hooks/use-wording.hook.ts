import type { Provider } from '../../../../../shared/schemas/connection.schema';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos dos projetos: o seletor de onde se trabalha e como cada agente roda para a pessoa. */
export interface Wording {
  readonly places: string;
  /** A pasta de configuração do usuário, fora de qualquer projeto. */
  readonly personal: string;
  readonly personalDetail: string;
  readonly openProject: string;
  readonly folder: string;
  readonly open: string;
  readonly cancel: string;
  readonly closeProject: (name: string) => string;
  /** O projeto sem `user.name` no git: a pessoa não tem arquivo em `.verbo/people/`. */
  readonly noPerson: string;
  readonly projectsFailed: string;
  readonly howYouRun: string;
  readonly projectDefault: string;
  readonly yours: string;
  readonly change: string;
  readonly useThis: string;
  readonly backToDefault: string;
  /** O provedor com que o agente roda para a pessoa não tem conta conectada nesta máquina. */
  readonly noAccountFor: (provider: Provider) => string;
  readonly whoYouAre: (person: string) => string;
  readonly noPersonHint: string;
}

const PROVIDERS: Readonly<Record<Provider, string>> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
};

const EN: Wording = {
  places: 'Workspace',
  personal: 'Personal',
  personalDetail: '~/.verbo-ade',
  openProject: 'Open project',
  folder: 'Folder of a git repository',
  open: 'Open',
  cancel: 'Cancel',
  closeProject: (name) => `Close ${name}`,
  noPerson: 'no git user.name',
  projectsFailed: 'Could not read the projects.',
  howYouRun: 'How you run it',
  projectDefault: 'Project default',
  yours: 'Yours',
  change: 'Change',
  useThis: 'Use this runtime',
  backToDefault: 'Back to the default',
  noAccountFor: (provider) =>
    `No ${PROVIDERS[provider]} account is connected here: pick another provider below or connect one.`,
  whoYouAre: (person) => `Saved in .verbo/people/${person}.yaml, versioned with the project.`,
  noPersonHint: 'Git does not say who you are here: set git config user.name to choose your own.',
};

const PT: Wording = {
  places: 'Ambiente',
  personal: 'Pessoal',
  personalDetail: '~/.verbo-ade',
  openProject: 'Abrir projeto',
  folder: 'Pasta de um repositório git',
  open: 'Abrir',
  cancel: 'Cancelar',
  closeProject: (name) => `Fechar ${name}`,
  noPerson: 'sem user.name no git',
  projectsFailed: 'Não deu para ler os projetos.',
  howYouRun: 'Como você roda',
  projectDefault: 'Padrão do projeto',
  yours: 'O seu',
  change: 'Trocar',
  useThis: 'Usar este runtime',
  backToDefault: 'Voltar ao padrão',
  noAccountFor: (provider) =>
    `Nenhuma conta do ${PROVIDERS[provider]} conectada aqui: escolha outro provedor abaixo ou conecte uma.`,
  whoYouAre: (person) => `Fica em .verbo/people/${person}.yaml, versionado com o projeto.`,
  noPersonHint:
    'O git não diz quem você é aqui: configure o git config user.name para escolher o seu.',
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos dos projetos, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
