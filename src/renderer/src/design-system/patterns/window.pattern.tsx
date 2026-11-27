import type { ReactElement, ReactNode } from 'react';
import { Footer } from '../primitives/footer.primitive';
import { Header } from '../primitives/header.primitive';
import { Layout } from '../primitives/layout.primitive';
import { Panel } from '../primitives/panel.primitive';

export interface WindowProps {
  /** O que o cabeçalho mostra: o que está aberto, e as ações dele (fechar, apagar). */
  readonly header: ReactNode;
  readonly children: ReactNode;
  /** O que fica preso embaixo, fora do que rola (a caixa de mensagem de um chat). */
  readonly footer?: ReactNode;
}

/**
 * Uma janela flutuante de uma seção: o cabeçalho, o conteúdo, que rola, e, se houver, o rodapé preso
 * embaixo. Várias ficam lado a lado.
 */
export function Window({ header, children, footer }: WindowProps): ReactElement {
  return (
    <Layout variant="tile">
      <Header>{header}</Header>
      <Panel>{children}</Panel>
      {footer !== undefined && <Footer>{footer}</Footer>}
    </Layout>
  );
}
