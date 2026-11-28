import { z } from 'zod';
import {
  browserActionSchema,
  tabIdSchema,
  type BrowserReply,
  type TabId,
} from '../../../../shared/schemas/browser.schema';
import type { AppTool, Chat, ToolAnswer } from '../../../../shared/schemas/chat.schema';
import type { RelayRepository } from '../repositories/relay.repository';
import type { DriveService } from './drive.service';

const tabField = z
  .string()
  .optional()
  .describe('A aba (b1, b2…, como a browser_tabs lista); sem ela, a aba desta conversa.');
const ref = z
  .string()
  .optional()
  .describe('A referência de um elemento (e12), como a browser_read devolveu.');

const tabsInput = z.object({
  action: z
    .enum(['list', 'open', 'select', 'close'])
    .optional()
    .describe(
      'list (o padrão), open (uma aba nova desta conversa), select (pôr à mostra) ou close.',
    ),
  tab: tabField,
  url: z.string().optional().describe('Com open: o endereço da aba nova.'),
});
const navigateInput = z.object({
  url: z
    .string()
    .min(1)
    .describe('O endereço (http://localhost:5173, example.com…) ou back, forward, reload.'),
  tab: tabField,
});
const readInput = z.object({
  find: z
    .string()
    .optional()
    .describe('Só os elementos cujo texto, nome ou papel tem isto (sem diferença de maiúsculas).'),
  tab: tabField,
});
const screenshotInput = z.object({ tab: tabField });
const clickInput = z.object({
  ref,
  x: z.number().int().optional().describe('Sem ref: o ponto x da página, em pixels da captura.'),
  y: z.number().int().optional().describe('Sem ref: o ponto y da página.'),
  double: z.boolean().optional().describe('Clique duplo.'),
  tab: tabField,
});
const typeInput = z.object({
  text: z.string().describe('O texto a digitar.'),
  ref: ref.describe('O campo (e12); sem ele, onde o foco está.'),
  clear: z.boolean().optional().describe('Apagar o que o campo tem antes (o padrão é não).'),
  submit: z.boolean().optional().describe('Apertar Enter depois.'),
  tab: tabField,
});
const pressInput = z.object({
  key: z.string().min(1).describe('A tecla ou o atalho: Enter, Escape, Tab, ArrowDown, ctrl+a…'),
  tab: tabField,
});
const scrollInput = z.object({
  direction: z.enum(['up', 'down', 'left', 'right']),
  amount: z.number().int().optional().describe('Quantos passos (o padrão é 3).'),
  ref: ref.describe('Rolar até este elemento aparecer, no lugar da direção.'),
  tab: tabField,
});
const evaluateInput = z.object({
  script: z
    .string()
    .min(1)
    .describe('O JavaScript, rodado na página; o valor da última expressão volta (em JSON).'),
  tab: tabField,
});
const logsInput = z.object({
  source: z.enum(['console', 'network']).describe('console (mensagens e erros) ou network.'),
  errors: z.boolean().optional().describe('Só os erros (e, na rede, as respostas 4xx/5xx).'),
  filter: z.string().optional().describe('Só as linhas que têm isto.'),
  tab: tabField,
});
const waitInput = z.object({
  text: z.string().optional().describe('Esperar este texto aparecer na página.'),
  seconds: z.number().optional().describe('Quanto esperar no máximo (ou só esperar), até 60.'),
  tab: tabField,
});

/** Uma ferramenta: o nome, o que dizer ao modelo, a entrada e o pedido que ela vira. */
interface Spec<S extends z.ZodRawShape> {
  readonly name: string;
  readonly description: string;
  readonly input: z.ZodObject<S>;
  readonly action: (input: z.infer<z.ZodObject<S>>) => unknown;
}

/** Uma ferramenta pronta: a entrada crua vira o pedido (ainda por validar), ou nada. */
interface Tool {
  readonly name: string;
  readonly description: string;
  readonly input: z.ZodObject<z.ZodRawShape>;
  readonly action: (input: unknown) => unknown;
}

function toolOf<S extends z.ZodRawShape>(spec: Spec<S>): Tool {
  return {
    name: spec.name,
    description: spec.description,
    input: spec.input,
    action: (input) => {
      const parsed = spec.input.safeParse(input);
      return parsed.success ? spec.action(parsed.data) : undefined;
    },
  };
}

const TABS: Spec<typeof tabsInput.shape> = {
  name: 'browser_tabs',
  description:
    'As abas do navegador embutido do Verbo ADE (o mesmo que a pessoa vê e usa na janela do navegador): list mostra todas (id, endereço, título, de quem é); open abre uma aba nova desta conversa (opcionalmente num endereço); select põe uma aba à mostra; close fecha. Cada conversa tem a sua aba, criada no primeiro uso; as outras ferramentas usam essa, a não ser que digam outra.',
  input: tabsInput,
  action: ({ action = 'list', url }) =>
    action === 'list' ? { kind: 'tabs' } : { kind: action, ...(url ? { url } : {}) },
};

const TOOLS: readonly Tool[] = [
  toolOf(TABS),
  toolOf({
    name: 'browser_navigate',
    description:
      'Leva a aba a um endereço (o servidor de desenvolvimento do projeto, uma página qualquer) e espera ela carregar; back, forward e reload andam no histórico. Devolve o endereço e o título.',
    input: navigateInput,
    action: ({ url }) => ({ kind: 'navigate', to: url }),
  }),
  toolOf({
    name: 'browser_read',
    description:
      'Lê a página: o endereço, o título, o texto visível e os elementos com que dá para interagir (links, botões, campos…), cada um com uma referência (e12) para browser_click, browser_type e browser_scroll. Prefira esta à captura para conferir texto e estrutura.',
    input: readInput,
    action: ({ find }) => ({ kind: 'read', ...(find ? { find } : {}) }),
  }),
  toolOf({
    name: 'browser_screenshot',
    description:
      'Uma captura da parte visível da página, em imagem, para conferir o visual (layout, cores, o que a pessoa vê).',
    input: screenshotInput,
    action: () => ({ kind: 'screenshot' }),
  }),
  toolOf({
    name: 'browser_click',
    description:
      'Clica num elemento (pela referência da browser_read) ou num ponto da página (x, y da captura), como um mouse de verdade.',
    input: clickInput,
    action: ({ ref: element, x, y, double }) => ({
      kind: 'click',
      ...(element ? { ref: element } : {}),
      ...(x === undefined ? {} : { x }),
      ...(y === undefined ? {} : { y }),
      ...(double ? { double } : {}),
    }),
  }),
  toolOf({
    name: 'browser_type',
    description:
      'Digita num campo (pela referência, ou onde o foco está), como um teclado de verdade; clear apaga o que havia, submit aperta Enter no fim.',
    input: typeInput,
    action: ({ text, ref: element, clear, submit }) => ({
      kind: 'type',
      text,
      ...(element ? { ref: element } : {}),
      ...(clear ? { clear } : {}),
      ...(submit ? { submit } : {}),
    }),
  }),
  toolOf({
    name: 'browser_press',
    description:
      'Aperta uma tecla ou um atalho na página (Enter, Escape, Tab, ArrowDown, ctrl+a…).',
    input: pressInput,
    action: ({ key }) => ({ kind: 'press', key }),
  }),
  toolOf({
    name: 'browser_scroll',
    description: 'Rola a página numa direção, ou até um elemento (pela referência) aparecer.',
    input: scrollInput,
    action: ({ direction, amount, ref: element }) => ({
      kind: 'scroll',
      direction,
      ...(amount === undefined ? {} : { amount }),
      ...(element ? { ref: element } : {}),
    }),
  }),
  toolOf({
    name: 'browser_evaluate',
    description:
      'Roda JavaScript na página (com await) para inspecionar ou depurar: o estado do app, o DOM, o localStorage. O valor da última expressão volta em JSON. Para mudar o app, mude o código, não a página.',
    input: evaluateInput,
    action: ({ script }) => ({ kind: 'evaluate', script }),
  }),
  toolOf({
    name: 'browser_logs',
    description:
      'O que a página registrou desde que carregou: as mensagens e os erros do console, ou os pedidos de rede (método, endereço, status). errors deixa só as falhas.',
    input: logsInput,
    action: ({ source, errors, filter }) => ({
      kind: 'logs',
      source,
      ...(errors ? { errors } : {}),
      ...(filter ? { filter } : {}),
    }),
  }),
  toolOf({
    name: 'browser_wait',
    description:
      'Espera um texto aparecer na página (até seconds, 30 por padrão) ou só espera os segundos dados (uma animação, um carregamento).',
    input: waitInput,
    action: ({ text, seconds }) => ({
      kind: 'wait',
      ...(text ? { text } : {}),
      ...(seconds === undefined ? {} : { seconds }),
    }),
  }),
];

/** A resposta do navegador como o modelo a recebe: o texto, com a imagem se veio uma. */
function answerOf(reply: BrowserReply): ToolAnswer {
  return reply.image ? { text: reply.text, image: reply.image } : reply.text;
}

/** A aba que a entrada diz (`undefined`: a desta conversa; `null`: um id que não é de aba). */
function tabOf(input: Record<string, unknown>): TabId | undefined | null {
  const wanted = input['tab'];
  if (wanted === undefined || wanted === '') return undefined;
  const parsed = tabIdSchema.safeParse(wanted);
  return parsed.success ? parsed.data : null;
}

/**
 * As ferramentas do navegador embutido, em todo chat, enquanto uma interface o oferece: abrir e
 * trocar abas, navegar, ler a página, capturar a tela, clicar, digitar, rolar, rodar JavaScript, ler
 * o console e a rede, e esperar. O navegador é o da interface (a mesma página que a pessoa vê na
 * janela do navegador); cada chat usa a aba dele, a menos que diga outra. Sem interface aberta,
 * nenhuma (o turno de uma rotina, sem ninguém, não tem navegador).
 */
export class ToolsService {
  constructor(
    private readonly relay: RelayRepository,
    private readonly drive: DriveService,
  ) {}

  execute(chat: Chat): AppTool[] {
    if (!this.relay.present()) return [];
    const owner = { chat: chat.id, title: chat.title.slice(0, 200) };
    return TOOLS.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input: tool.input,
      start: async (input) => {
        const action = browserActionSchema.safeParse(tool.action(input));
        const tab = tabOf(input);
        if (tab === null) return 'Essa aba não existe: veja os ids com browser_tabs.';
        if (!action.success) return `A entrada não serve para ${tool.name}.`;
        return answerOf(await this.drive.execute(owner, tab, action.data));
      },
    }));
  }
}
