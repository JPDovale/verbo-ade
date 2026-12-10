import { useState, type ReactElement } from 'react';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Strip } from '../../../design-system/primitives/strip.primitive';
import { Tab } from '../../../design-system/primitives/tab.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import { Viewport } from '../../../design-system/primitives/viewport.primitive';
import type { BrowserTab } from '../../../../../shared/schemas/browser.schema';
import { useTabs, type Scope, type Tabs } from '../hooks/use-tabs.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O endereço que a pessoa vê de uma aba (uma em branco fica com o campo vazio). */
function shownUrl(tab: BrowserTab | undefined): string {
  return tab === undefined || tab.url === 'about:blank' ? '' : tab.url;
}

/**
 * O campo do endereço da aba à mostra: enquanto a pessoa digita, o que ela digitou; Enter leva a aba
 * lá (ou abre uma, sem nenhuma). Troca de aba recomeça o campo (quem o usa dá a chave da aba).
 */
function Address({
  tab,
  browser,
}: {
  readonly tab: BrowserTab | undefined;
  readonly browser: Tabs;
}): ReactElement {
  const wording = useWording();
  const [draft, setDraft] = useState<string | null>(null);
  const submit = (): void => {
    const typed = (draft ?? '').trim();
    if (typed === '') return;
    if (tab) browser.go(tab.id, typed);
    else browser.open(typed);
    setDraft(null);
  };
  return (
    <TextField
      label={wording.address}
      onChange={setDraft}
      onSubmit={submit}
      value={draft ?? shownUrl(tab)}
    />
  );
}

/** Voltar, avançar, recarregar (ou parar, carregando) e o endereço da aba à mostra. */
function Tools({
  tab,
  browser,
}: {
  readonly tab: BrowserTab | undefined;
  readonly browser: Tabs;
}): ReactElement {
  const wording = useWording();
  const go = (to: 'back' | 'forward' | 'reload' | 'stop'): void => {
    if (tab) browser.go(tab.id, to);
  };
  return (
    <Strip variant="tools">
      <IconButton
        disabled={!tab?.back}
        icon="back"
        label={wording.back}
        onPress={() => go('back')}
        shape="small"
      />
      <IconButton
        disabled={!tab?.forward}
        icon="forward"
        label={wording.forward}
        onPress={() => go('forward')}
        shape="small"
      />
      <IconButton
        disabled={!tab}
        icon={tab?.loading ? 'stop' : 'reload'}
        label={tab?.loading ? wording.stop : wording.reload}
        onPress={() => go(tab?.loading ? 'stop' : 'reload')}
        shape="small"
      />
      <Address browser={browser} key={tab?.id ?? 'none'} tab={tab} />
    </Strip>
  );
}

export interface WindowComponentProps {
  /** Os botões de maximizar e fechar a janela, no canto do cabeçalho. */
  readonly close: ReactElement;
  readonly moves?: WindowMoves | undefined;
  /** O contexto da janela: ela mostra só as abas dele. */
  readonly scope: Scope;
}

/**
 * A janela do navegador embutido de um contexto: as abas dele (as dos agentes com o ícone deles), os
 * controles e a página à mostra no contexto, de verdade, na área que sobra (a pessoa usa a página ali
 * mesmo, como num navegador). Os agentes pilotam as mesmas abas; quem usa a aba à mostra aparece no
 * cabeçalho. A aba de outro contexto nunca aparece aqui, mesmo quando um agente a põe à mostra.
 */
export function WindowComponent({ close, moves, scope }: WindowComponentProps): ReactElement {
  const wording = useWording();
  const browser = useTabs(scope);
  const { view, tabs } = browser;
  const active = browser.shown;
  return (
    <Window
      fill
      header={
        <>
          <Icon name="browser" size="small" tone="faint" />
          <Text inline>{wording.browser}</Text>
          {active?.owner && (
            <Text inline size="small" tone="faint">
              {wording.usedBy(active.owner.title)}
            </Text>
          )}
          <Spacer />
          {close}
        </>
      }
      moves={moves}
    >
      <Strip variant="tabs">
        {tabs.map((tab) => (
          <Tab
            active={tab.id === active?.id}
            busy={tab.loading}
            closeLabel={wording.closeTab}
            icon={tab.owner ? 'agents' : 'browser'}
            key={tab.id}
            label={tab.title || shownUrl(tab) || wording.blank}
            onClose={() => browser.close(tab.id)}
            onPress={() => browser.select(tab.id)}
          />
        ))}
        <IconButton icon="add" label={wording.newTab} onPress={() => browser.open()} shape="tiny" />
      </Strip>
      <Tools browser={browser} tab={active} />
      <Viewport onBounds={browser.place}>
        {view.status === 'failed' && <Text tone="danger">{wording.failed}</Text>}
        {view.status === 'ready' && tabs.length === 0 && (
          <Stack gap="small">
            <Text tone="faint">{wording.empty}</Text>
            <Button icon="add" onPress={() => browser.open()}>
              {wording.newTab}
            </Button>
          </Stack>
        )}
      </Viewport>
    </Window>
  );
}
