import type { ReactElement, ReactNode } from 'react';
import { Header } from '../primitives/header.primitive';
import { Panel } from '../primitives/panel.primitive';
import { Tile, type Edge } from '../primitives/tile.primitive';

/** Como a janela se move: o cabeçalho é a alça, e as outras janelas podem ser soltas sobre ela. */
export interface WindowMoves {
  readonly onDragStart: () => void;
  readonly onDragEnd: () => void;
  readonly drop: Edge | undefined;
  readonly onDragOver: (edge: Edge) => void;
  readonly onDragLeave: () => void;
  readonly onDrop: (edge: Edge) => void;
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
}

/**
 * Uma janela flutuante de uma seção: o cabeçalho e o conteúdo, que rola. Com `moves`, segurar o
 * cabeçalho e soltar sobre outra janela a leva para o lado dela que acender. Um `footer` fica preso
 * embaixo, fora do que rola.
 */
export function Window({
  header,
  children,
  centered = false,
  moves,
  footer,
  follow = false,
}: WindowProps): ReactElement {
  return (
    <Tile
      drop={moves?.drop}
      onDragLeave={moves?.onDragLeave}
      onDragOver={moves?.onDragOver}
      onDrop={moves?.onDrop}
    >
      <Header onDragEnd={moves?.onDragEnd} onDragStart={moves?.onDragStart}>
        {header}
      </Header>
      <Panel follow={follow} footer={footer} layout={centered ? 'centered' : 'column'}>
        {children}
      </Panel>
    </Tile>
  );
}
