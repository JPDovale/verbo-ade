import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ToolLine } from './tool-line.primitive';

describe('ToolLine', () => {
  test('[TOOLLI-BUS-U01] while the tool runs: the icon, what it is doing and the loading spin, not pressable', () => {
    const { container } = render(<ToolLine icon="sandbox" title="Subindo o sandbox" />);
    expect(container.textContent).toBe('Subindo o sandbox');
    expect(
      Array.from(container.querySelectorAll('[data-icon]')).map((icon) =>
        icon.getAttribute('data-icon'),
      ),
    ).toStrictEqual(['sandbox', 'loading']);
    expect(container.querySelector('button')).toBeNull();
  });

  test('[TOOLLI-BUS-U02] done and pressable: the title, the detail, the state in its color and what pressing does', () => {
    const pressed: string[] = [];
    const { container } = render(
      <ToolLine
        detail="verbo/busca"
        hint="Abrir o sandbox"
        icon="sandbox"
        onPress={() => pressed.push('sandbox')}
        state={{ text: 'No ar', tone: 'positive' }}
        title="Loja"
      />,
    );
    const button = within(container).getByRole('button');
    expect(button.textContent).toBe('Lojaverbo/buscaNo arAbrir o sandbox');
    expect(within(container).getByText('No ar').className).toBe(
      'shrink-0 text-xs font-medium text-positive',
    );
    fireEvent.click(button);
    expect(pressed).toStrictEqual(['sandbox']);
  });

  test('[TOOLLI-BUS-U03] with an address, the line is a link opened outside the app', () => {
    const { container } = render(
      <ToolLine
        hint="Abrir no GitHub"
        href="https://github.com/a/b/pull/3"
        icon="pull"
        state={{ text: 'Aberto', tone: 'positive' }}
        title="Pull request #3"
      />,
    );
    const link = within(container).getByRole('link');
    expect(link.getAttribute('href')).toBe('https://github.com/a/b/pull/3');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  test('[TOOLLI-BUS-U04] without a way to open, it does not say what pressing would do', () => {
    const { container } = render(
      <ToolLine
        hint="Abrir"
        icon="test"
        state={{ text: 'Falhou', tone: 'danger' }}
        title="Testes"
      />,
    );
    expect(container.textContent).toBe('TestesFalhou');
  });
});
