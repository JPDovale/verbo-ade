import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Lightbox } from './lightbox.primitive';

describe('Lightbox', () => {
  test('[LIGHTB-BUS-U01] opens over everything with the focus, so the arrows and Escape work at once, and other keys do nothing', () => {
    const pressed: string[] = [];
    const { container } = render(
      <Lightbox
        after={<button type="button">depois</button>}
        before={<button type="button">antes</button>}
        footer="rodapé"
        header="cabeçalho"
        label="Imagem 1 de 2"
        onBack={() => pressed.push('back')}
        onForward={() => pressed.push('forward')}
        onLeave={() => pressed.push('leave')}
      >
        conteúdo
      </Lightbox>,
    );
    const dialog = within(container).getByRole('dialog', { name: 'Imagem 1 de 2' });
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(document.activeElement).toBe(dialog);
    expect(dialog.textContent).toBe('cabeçalhoantesconteúdodepoisrodapé');
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
    fireEvent.keyDown(dialog, { key: 'Enter' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(pressed).toStrictEqual(['forward', 'back', 'leave']);
  });

  test('[LIGHTB-BUS-U02] a click inside gives the focus back, so the keyboard keeps working', () => {
    const { container } = render(
      <Lightbox
        after={null}
        before={<button type="button">antes</button>}
        footer={null}
        header={null}
        label="caixa"
        onBack={() => {}}
        onForward={() => {}}
        onLeave={() => {}}
      >
        x
      </Lightbox>,
    );
    const button = within(container).getByRole('button');
    button.focus();
    fireEvent.click(button);
    expect(document.activeElement).toBe(within(container).getByRole('dialog'));
  });
});
