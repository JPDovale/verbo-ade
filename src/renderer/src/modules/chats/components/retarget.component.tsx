import type { ReactElement } from 'react';
import { Divider } from '../../../design-system/primitives/divider.primitive';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import {
  harnessEffortOf,
  settingOf,
  type HarnessDescriptor,
} from '../../../../../shared/schemas/harness.schema';
import { useRuntimeLabel, type RuntimeLabel } from '../../agents/hooks/use-runtime-label.hook';
import { useText } from '../../language/hooks/use-text.hook';

type Texts = ReturnType<typeof useText>;

/** As escolhas que a troca compara, antes das permissões que o harness declara. */
const MODEL = 'model';
const EFFORT = 'effort';

/**
 * O que a troca mostra de um runtime: o modelo, o esforço e as escolhas que o harness dele mostra na
 * caixa de mensagem, as que se trocam no meio do chat (sem o harness conhecido, só o modelo).
 */
function settingsOf(runtime: Runtime, harness: HarnessDescriptor | undefined): Map<string, string> {
  if (!harness) return new Map([[MODEL, runtime.model]]);
  return new Map([
    [MODEL, runtime.model],
    [EFFORT, harnessEffortOf(harness, runtime)],
    ...harness.settings
      .filter((setting) => setting.composer)
      .map((setting): [string, string] => [setting.key, settingOf(runtime, setting)]),
  ]);
}

/** O nome de uma configuração e o de um valor dela, nos textos. */
function named(text: Texts, setting: string, value: string): { label: string; value: string } {
  if (setting === MODEL) return { label: text.model, value };
  if (setting === EFFORT) return { label: text.effort, value: text.efforts[value] ?? value };
  return {
    label: text.permission[setting]?.title ?? setting,
    value: text.permissionOptions[value] ?? value,
  };
}

/** Cada mudança numa frase: o harness, e cada configuração que mudou (de → para). */
function changesOf(text: Texts, label: RuntimeLabel, from: Runtime, to: Runtime): string[] {
  const find = (provider: string): HarnessDescriptor | undefined =>
    label.harnesses.find((harness) => harness.id === provider);
  const before = settingsOf(from, find(from.provider));
  const after = settingsOf(to, find(to.provider));
  const provider =
    from.provider === to.provider
      ? []
      : [`${label.nameOf(from.provider)} → ${label.nameOf(to.provider)}`];
  const settings = [...after.keys()].flatMap((setting) => {
    const next = after.get(setting);
    const previous = before.get(setting);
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
  const label = useRuntimeLabel();
  return <Divider>{changesOf(text, label, from, to).join(' · ')}</Divider>;
}
