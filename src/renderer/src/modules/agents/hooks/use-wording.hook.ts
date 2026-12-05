import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da galeria, do acesso de um agente aos servidores MCP e dos evals dele. */
export interface Wording {
  /** A janela com os agentes e as salas de um lugar. */
  readonly gallery: string;
  /** O botão da galeria no cabeçalho de um grupo da barra. */
  readonly galleryOf: (name: string) => string;
  /** O botão dos testes no cabeçalho de um projeto. */
  readonly testsOf: (name: string) => string;
  readonly noAgentsYet: string;
  readonly noRoomsYet: string;
  readonly mcp: string;
  readonly mcpHint: string;
  readonly noMcp: string;
  readonly allTools: string;
  /** Quantas ferramentas de quantas o agente pode usar. */
  readonly someTools: (count: number) => string;
  readonly loadingTools: string;
  readonly toolsFailed: string;
  readonly evals: string;
  readonly evalsHint: string;
  readonly noEvals: string;
  /** Quantas rodadas de trabalho o agente tem para os evals passarem. */
  readonly attempts: (count: number) => string;
  readonly fewerAttempts: string;
  readonly moreAttempts: string;
  readonly evalName: string;
  readonly script: string;
  readonly suite: string;
  readonly suiteId: string;
  readonly scriptText: string;
  readonly addEval: string;
  readonly removeEval: (name: string) => string;
  readonly saveEvals: string;
  readonly savedEvals: string;
  /** O nome de uma aba pelo que ela mostra, quando o que ela mostra não tem nome próprio. */
  readonly tabNames: Readonly<
    Record<
      | 'chat'
      | 'sandbox'
      | 'new-sandbox'
      | 'tests'
      | 'metrics'
      | 'commands'
      | 'mine'
      | 'browser'
      | 'automations',
      string
    >
  >;
}

const EN: Wording = {
  gallery: 'Agents and rooms',
  galleryOf: (name) => `Agents and rooms of ${name}`,
  testsOf: (name) => `Tests of ${name}`,
  noAgentsYet: 'No agents yet.',
  noRoomsYet: 'No rooms yet.',
  mcp: 'MCP servers',
  mcpHint:
    'Which MCP servers of its account the agent can use, and which tools of each. The account chats use all of them.',
  noMcp: 'The accounts of this provider have no MCP server. Add them in Settings → Connections.',
  allTools: 'All tools',
  someTools: (count) => (count === 1 ? '1 tool' : `${String(count)} tools`),
  loadingTools: 'Listing the tools…',
  toolsFailed: 'Could not list the tools of this server.',
  evals: 'Evals',
  evalsHint:
    'Deterministic checks that run when the agent ends the turn of a task, in the folder it works in. Each passes only with exit code 0; if one fails, the agent gets the output to fix it.',
  noEvals: 'No eval yet: the work of the agent is accepted as it ends.',
  attempts: (count) => (count === 1 ? '1 round of work' : `${String(count)} rounds of work`),
  fewerAttempts: 'Fewer rounds',
  moreAttempts: 'More rounds',
  evalName: 'Name',
  script: 'Script',
  suite: 'Test suite',
  suiteId: 'Suite id (from .verbo/sandbox.yaml)',
  scriptText: 'Script (runs by its shebang, or by sh)',
  addEval: 'Add eval',
  removeEval: (name) => `Remove ${name}`,
  saveEvals: 'Save evals',
  tabNames: {
    chat: 'Chat',
    sandbox: 'Sandbox',
    'new-sandbox': 'New sandbox',
    tests: 'Tests',
    metrics: 'Metrics',
    commands: 'Command queue',
    mine: 'My settings',
    browser: 'Browser',
    automations: 'Automations',
  },
  savedEvals: 'Saved in the folder of the agent.',
};

const PT: Wording = {
  gallery: 'Agentes e salas',
  galleryOf: (name) => `Agentes e salas de ${name}`,
  testsOf: (name) => `Testes de ${name}`,
  noAgentsYet: 'Nenhum agente ainda.',
  noRoomsYet: 'Nenhuma sala ainda.',
  mcp: 'Servidores MCP',
  mcpHint:
    'Quais servidores MCP da conta o agente pode usar, e quais ferramentas de cada um. Os chats da conta usam todos.',
  noMcp: 'As contas deste provedor não têm servidor MCP. Adicione em Configurações → Conexões.',
  allTools: 'Todas as ferramentas',
  someTools: (count) => (count === 1 ? '1 ferramenta' : `${String(count)} ferramentas`),
  loadingTools: 'Listando as ferramentas…',
  toolsFailed: 'Não deu para listar as ferramentas deste servidor.',
  evals: 'Evals',
  evalsHint:
    'Verificações determinísticas que rodam quando o agente termina o turno de uma tarefa, na pasta em que ele trabalha. Cada uma só passa com código 0; se alguma falhar, o agente recebe a saída para corrigir.',
  noEvals: 'Nenhum eval ainda: o trabalho do agente é aceito como ele terminar.',
  attempts: (count) =>
    count === 1 ? '1 rodada de trabalho' : `${String(count)} rodadas de trabalho`,
  fewerAttempts: 'Menos rodadas',
  moreAttempts: 'Mais rodadas',
  evalName: 'Nome',
  script: 'Script',
  suite: 'Bateria de testes',
  suiteId: 'Id da bateria (do .verbo/sandbox.yaml)',
  scriptText: 'Script (roda pelo shebang, ou pelo sh)',
  addEval: 'Adicionar eval',
  removeEval: (name) => `Tirar ${name}`,
  saveEvals: 'Salvar evals',
  tabNames: {
    chat: 'Chat',
    sandbox: 'Sandbox',
    'new-sandbox': 'Novo sandbox',
    tests: 'Testes',
    metrics: 'Métricas',
    commands: 'Fila de comandos',
    mine: 'Minhas configurações',
    browser: 'Navegador',
    automations: 'Automações',
  },
  savedEvals: 'Salvo na pasta do agente.',
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos dos MCPs e dos evals de um agente, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
