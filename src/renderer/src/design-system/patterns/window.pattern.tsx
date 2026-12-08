import type { ReactElement, ReactNode } from 'react';
import { Header } from '../primitives/header.primitive';
import { Panel } from '../primitives/panel.primitive';
import { Split } from '../primitives/split.primitive';
import { Tile, type Edge } from '../primitives/tile.primitive';

/**
 * Como a janela vive entre as outras: a faixa das abas fica acima do cabeçalho e, quando há o que
 * arrastar (mais de uma aba na seção), o cabeçalho é a alça e as outras janelas (ou abas) podem ser
 * soltas sobre ela.
 */
export interface WindowMoves {
  readonly onDragStart?: (() => void) | undefined;
  readonly onDragEnd?: (() => void) | undefined;
  readonly drop?: Edge | undefined;
  readonly onDragOver?: ((edge: Edge) => void) | undefined;
  readonly onDragLeave?: (() => void) | undefined;
  readonly onDrop?: ((edge: Edge) => void) | undefined;
  /** A faixa das abas da janela (mesmo com uma aba só). */
  readonly tabs?: ReactNode;
  /** A pessoa tocou na janela (as abas novas vão para a janela em uso). */
  readonly onFocus?: (() => void) | undefined;
}

export interface WindowProps {
  /** O que o cabeçalho mostra: o que está aberto, e as ações dele (fechar, apagar). */
  readonly header: ReactNode;
  readonly children: ReactNode;
  /** O conteúdo no centro da janela, nos dois eixos (as boas-vindas). */
  readonly centered?: boolean;
  /** Arrastável pelo cabeçalho, e com lugar para soltar outras janelas. */
  readonly moves?: WindowMoves | undefined;
  /** O que fica preso no fundo, na coluna do conteúdo (a caixa de mensagem de um chat). */
  readonly footer?: ReactNode;
  /** Acompanha o conteúdo que cresce, enquanto a pessoa estiver no fim (um chat respondendo). */
  readonly follow?: boolean;
  /** O que a janela mostra (o chat aberto): quando muda, com `follow`, ela volta ao fim. */
  readonly anchor?: string | undefined;
  /**
   * O conteúdo ocupa a janela inteira, sem a coluna de leitura nem a rolagem (o navegador: as faixas
   * e a página). Aí o `footer` e o `follow` não valem.
   */
  readonly fill?: boolean;
  /**
   * A seção presa à direita, ao lado do conteúdo e do `footer` (o sandbox e os testes de um chat).
   * Não vale com `fill`.
   */
  readonly aside?: ReactNode;
  /**
   * O conteúdo numa coluna de leitura, de largura limitada (a conversa de um chat). Sem ela, ele
   * ocupa a largura toda da janela.
   */
  readonly reading?: boolean;
}

/** O conteúdo: na coluna de leitura que rola, ou ocupando a janela inteira (`fill`). */
function Content({
  children,
  fill,
  centered,
  follow,
  footer,
  aside,
  reading,
  anchor,
}: Required<Pick<WindowProps, 'children' | 'fill' | 'centered' | 'follow' | 'reading'>> &
  Pick<WindowProps, 'footer' | 'aside' | 'anchor'>): ReactNode {
  if (fill) return children;
  // A divisão fica sempre: a seção aparecer no meio de um chat não remonta o conteúdo.
  return (
    <Split aside={aside}>
      <Panel
        anchor={anchor}
        follow={follow}
        footer={footer}
        layout={centered ? 'centered' : 'column'}
        reading={reading}
      >
        {children}
      </Panel>
    </Split>
  );
}

/**
 * Uma janela flutuante de uma seção: as abas (com `moves`), o cabeçalho e o
 * conteúdo, que rola. Com `moves`, segurar o cabeçalho e soltar sobre outra janela a leva para o lado dela que acender. Um `footer` fica preso
 * embaixo, fora do que rola; um `aside` fica preso à direita; com `fill`, o conteúdo ocupa a janela
 * inteira.
 */
export function Window({
  header,
  children,
  centered = false,
  moves,
  footer,
  follow = false,
  fill = false,
  aside,
  reading = false,
  anchor,
}: WindowProps): ReactElement {
  const { tabs, onDragStart, onDragEnd, ...drops } = moves ?? {};
  return (
    <Tile {...drops}>
      {tabs}
      <Header onDragEnd={onDragEnd} onDragStart={onDragStart}>
        {header}
      </Header>
      <Content
        anchor={anchor}
        aside={aside}
        centered={centered}
        fill={fill}
        follow={follow}
        footer={footer}
        reading={reading}
      >
        {children}
      </Content>
    </Tile>
  );
}
