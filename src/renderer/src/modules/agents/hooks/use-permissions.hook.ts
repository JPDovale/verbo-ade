import { useState } from 'react';
import type { Agent } from '../../../../../shared/schemas/agent.schema';

type Runtime = Agent['runtime'];
type ClaudeRuntime = Extract<Runtime, { provider: 'claude-code' }>;
type CodexRuntime = Extract<Runtime, { provider: 'codex' }>;

/**
 * As escolhas de permissão, cada uma com as opções exatamente como o provedor as aceita: o modo de
 * permissão do Claude Code (`PermissionMode`) e, no Codex, a política de aprovação (`ApprovalMode`),
 * a sandbox (`SandboxMode`), a rede (`networkAccessEnabled`) e a busca na web (`webSearchMode`).
 */
const OPTIONS = {
  permissionMode: [
    'default',
    'acceptEdits',
    'plan',
    'dontAsk',
    'auto',
    'bypassPermissions',
  ] satisfies readonly ClaudeRuntime['permissionMode'][],
  approvalPolicy: [
    'untrusted',
    'on-failure',
    'on-request',
    'never',
  ] satisfies readonly CodexRuntime['approvalPolicy'][],
  sandbox: [
    'read-only',
    'workspace-write',
    'danger-full-access',
  ] satisfies readonly CodexRuntime['sandbox'][],
  network: ['off', 'on'],
  webSearch: ['disabled', 'cached', 'live'] satisfies readonly NonNullable<
    CodexRuntime['webSearch']
  >[],
} as const;

/** As ferramentas do Claude Code que a criação deixa liberar ou bloquear, com os nomes do SDK. */
const TOOLS = [
  'Read',
  'Glob',
  'Grep',
  'Edit',
  'Write',
  'NotebookEdit',
  'Bash',
  'WebFetch',
  'WebSearch',
  'Agent',
  'TodoWrite',
] as const;

/** O que vale para uma ferramenta: o que o modo diz, sempre liberada, ou bloqueada. */
const RULES = ['ask', 'allow', 'deny'] as const;

type Options = typeof OPTIONS;
type Choice = keyof Options;
type Choices = { readonly [K in Choice]: Options[K][number] };
type Tool = (typeof TOOLS)[number];
type Rule = (typeof RULES)[number];

const DEFAULTS: Choices = {
  permissionMode: 'default',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
  network: 'off',
  webSearch: 'disabled',
};

export interface PermissionsEditor {
  readonly choices: Choices;
  readonly options: Options;
  readonly tools: readonly Tool[];
  readonly rules: readonly Rule[];
  /** A regra de cada ferramenta (sem regra, a do modo). */
  readonly ruleOf: (tool: Tool) => Rule;
  /** Troca uma escolha, se o valor é uma das opções dela. */
  readonly choose: (choice: Choice, id: string) => void;
  /** Troca a regra de uma ferramenta, se o valor é uma das regras. */
  readonly chooseRule: (tool: Tool, id: string) => void;
  /** Volta tudo ao padrão (outro agente). */
  readonly reset: () => void;
  /** As permissões no formato do Claude Code. */
  readonly claude: Pick<ClaudeRuntime, 'permissionMode' | 'allowedTools' | 'disallowedTools'>;
  /** As permissões no formato do Codex. */
  readonly codex: Pick<CodexRuntime, 'approvalPolicy' | 'sandbox' | 'networkAccess' | 'webSearch'>;
}

/**
 * As permissões de um agente novo, nas duas formas que os provedores aceitam: o modo e as ferramentas
 * liberadas ou bloqueadas do Claude Code, e as aprovações, a sandbox, a rede e a busca do Codex.
 * Tudo começa no padrão mais cauteloso de cada um.
 */
export function usePermissions(): PermissionsEditor {
  const [choices, setChoices] = useState<Choices>(DEFAULTS);
  const [rules, setRules] = useState<Readonly<Partial<Record<Tool, Rule>>>>({});
  const toolsWith = (rule: Rule): string[] => TOOLS.filter((tool) => rules[tool] === rule);
  return {
    choices,
    options: OPTIONS,
    tools: TOOLS,
    rules: RULES,
    ruleOf: (tool) => rules[tool] ?? 'ask',
    choose: (choice, id) => {
      const options: readonly string[] = OPTIONS[choice];
      if (options.includes(id)) setChoices((current) => ({ ...current, [choice]: id }));
    },
    chooseRule: (tool, id) => {
      const rule = RULES.find((option) => option === id);
      if (rule) setRules((current) => ({ ...current, [tool]: rule }));
    },
    reset: () => {
      setChoices(DEFAULTS);
      setRules({});
    },
    claude: {
      permissionMode: choices.permissionMode,
      allowedTools: toolsWith('allow'),
      disallowedTools: toolsWith('deny'),
    },
    codex: {
      approvalPolicy: choices.approvalPolicy,
      sandbox: choices.sandbox,
      networkAccess: choices.network === 'on',
      webSearch: choices.webSearch,
    },
  };
}
