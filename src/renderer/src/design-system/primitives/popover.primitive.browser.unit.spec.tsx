import { fireEvent, render, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, test } from 'vitest';
import { Popover } from './popover.primitive';
import { Text } from './text.primitive';

/**
 * O painel num navegador de verdade (o projeto `browser`: Chromium headless, com os tokens e o
 * Tailwind do app), aberto de um botão no pé da janela, como na barra de status. O painel é comparado
 * com a própria janela e com o próprio conteúdo, nunca com números escritos aqui.
 */

/** Muitas linhas: um painel mais alto que a janela (os detalhes de uma máquina com muitas GPUs). */
const LINES = Array.from({ length: 80 }, (_, line) => `linha ${String(line)}`);

/** Espera as fontes e um quadro da tela: o que se mede é o que a pessoa vê. */
async function painted(): Promise<void> {
  await document.fonts.ready;
  await new Promise(requestAnimationFrame);
}

/** Um lugar preso ao canto de baixo da janela, à direita, como o botão na barra de status. */
function corner(): HTMLElement {
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.right = '0';
  host.style.bottom = '0';
  return document.body.appendChild(host);
}

/** Abre o painel com o conteúdo dado, no pé da janela, e devolve o painel já desenhado. */
async function opened(children: ReactNode): Promise<HTMLElement> {
  const { container } = render(
    <Popover label="Uso da máquina" trigger={<span>CPU</span>} width="wide">
      {children}
    </Popover>,
    { container: corner() },
  );
  const view = within(container);
  fireEvent.click(view.getByRole('button', { name: 'Uso da máquina' }));
  const panel = view.getByText('linha 0').parentElement ?? container;
  await painted();
  return panel;
}

describe('Popover (browser)', () => {
  test('[POPOVR-BRW-U01] a panel taller than the window stays inside it, from the top, and scrolls within to its last line', async () => {
    const panel = await opened([
      <Text inline key="title">
        Título
      </Text>,
      ...LINES.map((line) => <span key={line}>{line}</span>),
    ]);
    const title = within(panel).getByText('Título');
    expect(title.clientHeight).toBe(title.scrollHeight);
    const top = panel.getBoundingClientRect().top;
    const scrollable = panel.scrollHeight > panel.clientHeight;
    panel.scrollTop = panel.scrollHeight;
    await painted();
    const last = within(panel).getByText('linha 79').getBoundingClientRect();
    expect([
      top > 0,
      scrollable,
      panel.scrollTop > 0,
      last.bottom <= panel.getBoundingClientRect().bottom,
    ]).toStrictEqual([true, true, true, true]);
  });

  test('[POPOVR-BRW-U02] a panel that fits keeps the height of what it holds, with nothing to scroll', async () => {
    const panel = await opened(<span>linha 0</span>);
    expect([panel.scrollHeight, panel.getBoundingClientRect().top > 0]).toStrictEqual([
      panel.clientHeight,
      true,
    ]);
  });
});
