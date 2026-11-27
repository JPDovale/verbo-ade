import type { ReactElement } from 'react';
import { Divider } from '../../../design-system/primitives/divider.primitive';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import { useText } from '../../language/hooks/use-text.hook';

type Texts = ReturnType<typeof useText>;
type Setting = 'model' | 'effort' | 'permissionMode' | 'approvalPolicy' | 'sandbox';

/** Os nomes dos provedores, como aparecem na troca. */
const PROVIDERS: Readonly<Record<Runtime['provider'], string>> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
};

/** As configurações, na ordem em que a troca as mostra. */
const SETTINGS: readonly Setting[] = [
  'model',
  'effort',
  'permissionMode',
  'approvalPolicy',
  'sandbox',
];

/** O que a troca mostra de um runtime: o modelo, o esforço e as permissões da forma do provedor. */
function settingsOf(runtime: Runtime): Partial<Record<Setting, string>> {
  if (runtime.provider === 'codex')
    return {
      model: runtime.model,
      effort: runtime.reasoningEffort,
      approvalPolicy: runtime.approvalPolicy,
      sandbox: runtime.sandbox,
    };
  return { model: runtime.model, effort: runtime.effort, permissionMode: runtime.permissionMode };
}

/** O nome de uma configuração e o de um valor dela, nos textos. */
function named(text: Texts, setting: Setting, value: string): { label: string; value: string } {
  if (setting === 'model') return { label: text.model, value };
  if (setting === 'effort') {
    const effort = Object.entries(text.efforts).find(([id]) => id === value);
    return { label: text.effort, value: effort?.[1] ?? value };
  }
  return { label: text.permission[setting].title, value: text.permissionOptions[value] ?? value };
}

/** Cada mudança numa frase: o provedor, e cada configuração que mudou (de → para). */
function changesOf(text: Texts, from: Runtime, to: Runtime): string[] {
  const before = settingsOf(from);
  const after = settingsOf(to);
  const provider =
    from.provider === to.provider
      ? []
      : [`${PROVIDERS[from.provider]} → ${PROVIDERS[to.provider]}`];
  const settings = SETTINGS.flatMap((setting) => {
    const next = after[setting];
    const previous = before[setting];
    if (next === undefined || next === previous) return [];
    const now = named(text, setting, next);
    if (previous === undefined) return [`${now.label}: ${now.value}`];
    return [`${now.label}: ${named(text, setting, previous).value} → ${now.value}`];
  });
  return [...provider, ...settings];
}

/**
 * Uma troca no meio do chat, numa linha que divide a conversa: o que mudou daqui em diante (o
 * provedor, o modelo, o esforço, as permissões), cada coisa com o antes e o depois.
 */
export function RetargetComponent({
  from,
  to,
}: {
  readonly from: Runtime;
  readonly to: Runtime;
}): ReactElement {
  const text = useText();
  return <Divider>{changesOf(text, from, to).join(' · ')}</Divider>;
}
