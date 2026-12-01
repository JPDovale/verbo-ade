import { act, fireEvent, render, renderHook, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useTiles, type Tiles } from '../hooks/use-tiles.hook';
import { TabsComponent } from './tabs.component';

/** A faixa das abas da primeira janela, com as janelas de verdade. */
function Harness({ tiles }: { readonly tiles: Tiles }) {
  return (
    <>
      {tiles.columns
        .flat()
        .slice(0, 1)
        .map((tile) => (
          <TabsComponent
            key={tile.id}
            labels={{ t1: { label: 'Revisão do login', icon: 'chats' } }}
            tile={tile}
            tiles={tiles}
          />
        ))}
    </>
  );
}

describe('TabsComponent', () => {
  test('[TABS-BUS-U01] shows each tab of the window, by the name it told or by what it shows; pressing one shows it, the X closes it', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.measure(600));
    act(() => result.current.open({ kind: 'browser' }));
    act(() => result.current.open({ kind: 'chat', slug: 'login' }));
    const { container, rerender } = render(<Harness tiles={result.current} />);
    const view = within(container);
    expect(view.getAllByRole('button', { name: /./ }).map((button) => button.title)).toStrictEqual([
      'Browser',
      'Close',
      'Revisão do login',
      'Close',
    ]);
    fireEvent.click(view.getByTitle('Browser'));
    rerender(<Harness tiles={result.current} />);
    expect(view.getByTitle('Browser').getAttribute('aria-current')).toBe('page');
    fireEvent.click(view.getAllByTitle('Close')[1] ?? container);
    expect(result.current.tabs.map((tab) => tab.context.kind)).toStrictEqual(['browser']);
  });
});
