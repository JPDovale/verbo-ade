import { useState } from 'react';
import {
  stored,
  type HarnessDescriptor,
  type HarnessSetting,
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
  /** Volta tudo ao padrão (outro agente). */
  readonly reset: () => void;
  /** As permissões no formato do runtime do harness: cada escolha e as ferramentas liberadas ou bloqueadas. */
  readonly grantedBy: (harness: HarnessDescriptor) => Granted;
}

/**
 * As permissões de um agente novo, na forma que o harness declara: as escolhas dele (cada uma pela
 * chave do runtime, com as opções e o padrão dele) e, se ele deixa, as ferramentas liberadas ou
 * bloqueadas uma a uma. Tudo começa no padrão de cada escolha; trocar de harness mantém o que a
 * chave dele já tinha.
 */
export function usePermissions(): PermissionsEditor {
  const [choices, setChoices] = useState<Readonly<Record<string, string>>>({});
  const [rules, setRules] = useState<Readonly<Record<string, Rule>>>({});
  const valueOf = (setting: HarnessSetting): string => {
    const chosen = choices[setting.key];
    return chosen !== undefined && setting.options.includes(chosen) ? chosen : setting.default;
  };
  const ruleOf = (tool: string): Rule => rules[tool] ?? 'ask';
  return {
    valueOf,
    rules: RULES,
    ruleOf,
    choose: (setting, id) => {
      if (setting.options.includes(id))
        setChoices((current) => ({ ...current, [setting.key]: id }));
    },
    chooseRule: (tool, id) => {
      const rule = RULES.find((option) => option === id);
      if (rule) setRules((current) => ({ ...current, [tool]: rule }));
    },
    reset: () => {
      setChoices({});
      setRules({});
    },
    grantedBy: (harness) => {
      const settings = Object.fromEntries(
        harness.settings.map((setting) => [setting.key, stored(setting, valueOf(setting))]),
      );
      const ruled = harness.rules;
      if (!ruled) return settings;
      // As do harness e, depois delas, as que só têm regra (as de um MCP, vindas de um chat aberto).
      const known = [
        ...ruled.tools,
        ...Object.keys(rules).filter((tool) => !ruled.tools.includes(tool)),
      ];
      const toolsWith = (rule: Rule): string[] => known.filter((tool) => ruleOf(tool) === rule);
      return { ...settings, [ruled.allow]: toolsWith('allow'), [ruled.deny]: toolsWith('deny') };
    },
  };
}
