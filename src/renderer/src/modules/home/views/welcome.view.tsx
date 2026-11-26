import type { ReactElement } from 'react';
import imagoMark from '../../../assets/imago.svg';
import { Hero } from '../../../design-system/patterns/hero.pattern';
import { Code } from '../../../design-system/primitives/code.primitive';
import { Screen } from '../../../design-system/primitives/screen.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { VersionsComponent } from '../../system/components/versions.component';

/** A tela de boas-vindas. */
export function WelcomeView(): ReactElement {
  return (
    <Screen>
      <Hero
        mark={imagoMark}
        name="Imago ADE"
        title={
          <>
            Agentes no centro do{' '}
            <Text inline tone="accent">
              desenvolvimento
            </Text>
          </>
        }
      >
        <Text tone="muted">
          Pressione <Code>F12</Code> para abrir o DevTools
        </Text>
      </Hero>
      <VersionsComponent />
    </Screen>
  );
}
