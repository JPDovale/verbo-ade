import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos do acesso de um agente aos servidores MCP. */
export interface Wording {
  readonly mcp: string;
  readonly mcpHint: string;
  readonly noMcp: string;
  readonly allTools: string;
  /** Quantas ferramentas de quantas o agente pode usar. */
  readonly someTools: (count: number) => string;
  readonly loadingTools: string;
  readonly toolsFailed: string;
}

const EN: Wording = {
  mcp: 'MCP servers',
  mcpHint:
    'Which MCP servers of its account the agent can use, and which tools of each. The account chats use all of them.',
  noMcp: 'The accounts of this provider have no MCP server. Add them in Settings → Connections.',
  allTools: 'All tools',
  someTools: (count) => (count === 1 ? '1 tool' : `${String(count)} tools`),
  loadingTools: 'Listing the tools…',
  toolsFailed: 'Could not list the tools of this server.',
};

const PT: Wording = {
  mcp: 'Servidores MCP',
  mcpHint:
    'Quais servidores MCP da conta o agente pode usar, e quais ferramentas de cada um. Os chats da conta usam todos.',
  noMcp: 'As contas deste provedor não têm servidor MCP. Adicione em Configurações → Conexões.',
  allTools: 'Todas as ferramentas',
  someTools: (count) => (count === 1 ? '1 ferramenta' : `${String(count)} ferramentas`),
  loadingTools: 'Listando as ferramentas…',
  toolsFailed: 'Não deu para listar as ferramentas deste servidor.',
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos dos MCPs de um agente, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
