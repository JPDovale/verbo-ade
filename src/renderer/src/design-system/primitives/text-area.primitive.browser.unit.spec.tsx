import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { TextArea } from './text-area.primitive';

/**
 * A camada do texto ouvido num navegador de verdade (o projeto `browser`: Chromium headless, com os
 * tokens e o Tailwind do app): ela cobre o campo inteiro, quebra as linhas onde ele quebra e rola com
 * ele. A camada é comparada com o próprio campo, nunca com números escritos aqui (que dependem da fonte).
 */

/** Um valor de várias linhas, com uma linha longa que quebra, maior que a caixa e com uma quebra no fim. */
const LONG = `${'Uma linha comprida que quebra no fim da caixa, '.repeat(30)}\n${'linha curta\n'.repeat(60)}`;

/** A caixa de um elemento na janela. */
function boxOf(element: Element | null) {
  const rect = element?.getBoundingClientRect();
  return rect && { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

/** Espera as fontes e um quadro da tela: o que se mede é o que a pessoa vê. */
async function painted(): Promise<void> {
  await document.fonts.ready;
  await new Promise(requestAnimationFrame);
}

describe('TextArea', () => {
  test('[TEXTAR-BRW-U01] the layer of the text heard sits behind the field, has its box, breaks the lines where it does and scrolls with it', async () => {
    const { container } = render(
      <TextArea
        label="Mensagem"
        onChange={() => {}}
        provisional={{ start: 100, end: 400 }}
        value={LONG}
        variant="bare"
      />,
    );
    const field = within(container).getByLabelText('Mensagem');
    const layer = field.previousElementSibling;
    await painted();
    const still = [boxOf(layer), layer?.scrollHeight, layer?.clientWidth];
    field.scrollTop = field.scrollHeight;
    await painted();
    await painted();
    expect([
      layer?.nextElementSibling === field,
      getComputedStyle(field).backgroundColor,
      getComputedStyle(field).zIndex,
      layer && getComputedStyle(layer).zIndex,
      field.parentElement && getComputedStyle(field.parentElement).isolation,
      still,
      field.scrollTop > 0,
      layer?.scrollTop,
    ]).toStrictEqual([
      true,
      'rgba(0, 0, 0, 0)',
      'auto',
      '-10',
      'isolate',
      [boxOf(field), field.scrollHeight, field.clientWidth],
      true,
      field.scrollTop,
    ]);
  });
});
