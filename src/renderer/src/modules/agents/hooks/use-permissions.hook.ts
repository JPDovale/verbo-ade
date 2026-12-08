import { useState } from 'react';
import {
  stored,
  type HarnessDescriptor,
  type HarnessSetting,
  type Runtime,
} from '../../../../../shared/schemas/harness.schema';

/** O que vale para uma ferramenta: o que o modo diz, sempre liberada, ou bloqueada. */
const RULES = ['ask', 'allow', 'deny'] as const;

type Rule = (typeof RULES)[number];

/** As escolhas de permissão de um runtime, nas chaves que o harness declara. */
type Granted = Readonly<Record<string, string | boolean | string[]>>;

export interface PermissionsEditor {
  /** O valor escolhido de uma escolha do harness (sem escolha, o padrão dela). */
  readonly valueOf: (setting: HarnessSetting) => string;
  readonly rules: readonly Rule[];
  /** A regra de cada ferramenta (sem regra, a do modo). */
  readonly ruleOf: (tool: string) => Rule;
  /** Troca uma escolha, se o valor é uma das opções dela. */
  readonly choose: (setting: HarnessSetting, id: string) => void;
  /**
   * Troca a regra de uma ferramenta, se o valor é uma das regras. Uma ferramenta fora da lista do
   * harness (a de um MCP) também vale: ela vai no runtime depois das dele.
   */
  readonly chooseRule: (tool: string, id: string) => void;
  /** Volta tudo ao começo: o padrão (outro agente) ou, editando, o que o agente tem. */
  readonly reset: () => void;
  /** Nada foi trocado desde o começo (ou desde o último `reset`). */
  readonly pristine: boolean;
  /** As permissões no formato do runtime do harness: cada escolha e as ferramentas liberadas ou bloqueadas. */
  readonly grantedBy: (harness: HarnessDescriptor) => Granted;
}

/** As escolhas de um runtime, como texto: cada chave com texto, e as ligadas ou desligadas. */
function choicesOf(runtime: Runtime | undefined): Readonly<Record<string, string>> {
  if (!runtime) return {};
  return Object.fromEntries(
    Object.entries(runtime).flatMap(([key, value]): [string, string][] => {
      if (typeof value === 'string') return [[key, value]];
      if (typeof value === 'boolean') return [[key, value ? 'on' : 'off']];
      return [];
    }),
  );
}

/** As regras das ferramentas que o runtime libera ou bloqueia, nas chaves do harness dele. */
function rulesOf(
  runtime: Runtime | undefined,
  harness: HarnessDescriptor | undefined,
): Readonly<Record<string, Rule>> {
  const keys = harness?.rules;
  if (!runtime || !keys) return {};
  const listed = (key: string): string[] => {
    const value = runtime[key];
    return Array.isArray(value) ? value : [];
  };
  return {
    ...Object.fromEntries(listed(keys.allow).map((tool) => [tool, 'allow' as const])),
    ...Object.fromEntries(listed(keys.deny).map((tool) => [tool, 'deny' as const])),
  };
}

const NONE: Readonly<Record<string, never>> = {};

/**
 * As permissões de um agente, na forma que o harness declara: as escolhas dele (cada uma pela
 * chave do runtime, com as opções e o padrão dele) e, se ele deixa, as ferramentas liberadas ou
 * bloqueadas uma a uma. Um agente novo começa no padrão de cada escolha; editando um que existe
 * (`seed`, o runtime dele, e os harnesses conhecidos), começa no que ele tem. Trocar de harness
 * mantém o que a chave dele já tinha.
 */
export function usePermissions(
  seed?: Runtime,
  harnesses: readonly HarnessDescriptor[] = [],
): PermissionsEditor {
  const [initialChoices] = useState(() => choicesOf(seed));
  const [choices, setChoices] = useState<Readonly<Record<string, string>>>(initialChoices);
  const [rules, setRules] = useState<Readonly<Record<string, Rule>>>(NONE);
  // As regras do agente dependem do harness dele, que chega do servidor depois: valem por baixo.
  const seeded = rulesOf(
    seed,
    harnesses.find((harness) => harness.id === seed?.provider),
  );
  const valueOf = (setting: HarnessSetting): string => {
    const chosen = choices[setting.key];
    return chosen !== undefined && setting.options.includes(chosen) ? chosen : setting.default;
  };
  const ruleOf = (tool: string): Rule => rules[tool] ?? seeded[tool] ?? 'ask';
  return {
    valueOf,
    rules: RULES,
    ruleOf,
    pristine: choices === initialChoices && rules === NONE,
    choose: (setting, id) => {
      if (setting.options.includes(id))
        setChoices((current) => ({ ...current, [setting.key]: id }));
    },
    chooseRule: (tool, id) => {
      const rule = RULES.find((option) => option === id);
      if (rule) setRules((current) => ({ ...current, [tool]: rule }));
    },
    reset: () => {
      setChoices(initialChoices);
      setRules(NONE);
    },
    grantedBy: (harness) => {
      const settings = Object.fromEntries(
        harness.settings.map((setting) => [setting.key, stored(setting, valueOf(setting))]),
      );
      const ruled = harness.rules;
      if (!ruled) return settings;
      // As do harness e, depois delas, as que só têm regra (as de um MCP, vindas de um chat aberto
      // ou do agente editado).
      const own = harness.id === seed?.provider ? Object.keys(seeded) : [];
      const extra = [...own, ...Object.keys(rules)].filter((tool) => !ruled.tools.includes(tool));
      const known = [...ruled.tools, ...new Set(extra)];
      const toolsWith = (rule: Rule): string[] => known.filter((tool) => ruleOf(tool) === rule);
      return { ...settings, [ruled.allow]: toolsWith('allow'), [ruled.deny]: toolsWith('deny') };
    },
  };
}
