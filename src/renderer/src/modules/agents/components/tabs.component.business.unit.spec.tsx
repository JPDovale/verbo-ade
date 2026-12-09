import { act, fireEvent, render, renderHook, within } from '@testing-library/react';
import { useReducer } from 'react';
import { describe, expect, test } from 'vitest';
import { tilesReducer } from '../reducers/tiles.reducer';
import { useTiles, type Tiles } from '../hooks/use-tiles.hook';
import { TabsComponent } from './tabs.component';

/** Uma mesa só, guardada aqui, nas boas-vindas: a vista dela muda pelo layout. */
function useDeskTiles() {
  const [state, dispatch] = useReducer(tilesReducer, {
    columns: [['w0']],
    frames: { w0: { tabs: ['t0'], active: 't0' } },
    contexts: { t0: { kind: 'welcome' } },
    next: 1,
  });
  return useTiles(state, dispatch);
}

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
    const { result } = renderHook(() => useDeskTiles());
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

  test('[TABS-BUS-U02] a tab carries the sign of what it shows (a chat working, waiting or finished unseen)', () => {
    const { result } = renderHook(() => useDeskTiles());
    act(() => result.current.measure(600));
    act(() => result.current.open({ kind: 'chat', slug: 'login' }));
    act(() => result.current.open({ kind: 'browser' }));
    const { container } = render(
      <>
        {result.current.columns[0]?.slice(0, 1).map((one) => (
          <TabsComponent
            key={one.id}
            labels={{}}
            markOf={(context) => context.kind === 'chat' && <i>trabalhando</i>}
            tile={one}
            tiles={result.current}
          />
        ))}
      </>,
    );
    expect(within(container).getByTitle('Chat').textContent).toBe('Chattrabalhando');
    expect(within(container).getByTitle('Browser').textContent).toBe('Browser');
  });
});
