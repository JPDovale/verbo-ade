import type { ReactElement, ReactNode } from 'react';
import { Header } from '../primitives/header.primitive';
import { Layout } from '../primitives/layout.primitive';
import { Panel } from '../primitives/panel.primitive';

export interface WindowProps {
  /** O que o cabeçalho mostra: o que está aberto, e as ações dele (fechar, apagar). */
  readonly header: ReactNode;
  readonly children: ReactNode;
}

/** Uma janela flutuante de uma seção: o cabeçalho e o conteúdo, que rola. Várias ficam lado a lado. */
export function Window({ header, children }: WindowProps): ReactElement {
  return (
    <Layout variant="tile">
      <Header>{header}</Header>
      <Panel>{children}</Panel>
    </Layout>
  );
}
