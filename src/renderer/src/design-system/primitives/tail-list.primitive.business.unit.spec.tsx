import { act, render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { TailList } from './tail-list.primitive';

const MARKER = '<div aria-hidden="true" class="h-px w-full shrink-0"></div>';

/** Os números de 1 a `count`, cada um um item. */
function numbers(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index + 1);
}

/** O observador do começo, por parâmetro: guarda cada aviso e conta as paradas. */
function watcher() {
  const seen = { near: new Array<() => void>(), markers: new Array<Element>(), stopped: 0 };
  const watch = (marker: Element, near: () => void) => {
    seen.markers.push(marker);
    seen.near.push(near);
    return () => {
      seen.stopped += 1;
    };
  };
  return { seen, watch };
}

/**
 * O que rola, por parâmetro: a posição dada e a altura de 100 px por item montado ao lado do
 * marcador (a lista que o marcador abre).
 */
function scrolled(top: number) {
  const list: { element: Element } = { element: document.createElement('div') };
  const box = {
    scrollTop: top,
    get scrollHeight() {
      return list.element.querySelectorAll('span').length * 100;
    },
  };
  const scroller = (marker: Element) => {
    list.element = marker.parentElement ?? list.element;
    return box;
  };
  return { box, scroller };
}

function List({
  items,
  watch,
}: {
  readonly items: readonly number[];
  readonly watch: (marker: Element, near: () => void) => () => void;
}) {
  return (
    <TailList items={items} keyOf={(item) => item} size={3} watch={watch}>
      {(item, index) => (
        <span>
          {item}@{index}
        </span>
      )}
    </TailList>
  );
}

describe('TailList', () => {
  test('[TAILLI-BUS-U01] an empty list shows nothing and watches nothing', () => {
    const { seen, watch } = watcher();
    const { container } = render(<List items={[]} watch={watch} />);
    expect(container.innerHTML).toBe('');
    expect(seen.markers.length).toBe(0);
  });

  test('[TAILLI-BUS-U02] fewer items than the window: all of them, in order, with no marker', () => {
    const { seen, watch } = watcher();
    const { container } = render(<List items={numbers(2)} watch={watch} />);
    expect(container.innerHTML).toBe('<span>1@0</span><span>2@1</span>');
    expect(seen.markers.length).toBe(0);
  });

  test('[TAILLI-BUS-U03] more items than the window: only the last ones, after the marker that is watched', () => {
    const { seen, watch } = watcher();
    const { container } = render(<List items={numbers(8)} watch={watch} />);
    expect(container.innerHTML).toBe(`${MARKER}<span>6@5</span><span>7@6</span><span>8@7</span>`);
    expect(seen.markers).toStrictEqual([container.firstElementChild]);
  });

  test('[TAILLI-BUS-U04] scrolling to the end of the list (the start, above): each time the marker comes near, one more window enters, until the whole list', () => {
    const { seen, watch } = watcher();
    const { container } = render(<List items={numbers(8)} watch={watch} />);
    act(() => seen.near[0]?.());
    expect(container.innerHTML).toBe(
      `${MARKER}<span>3@2</span><span>4@3</span><span>5@4</span><span>6@5</span><span>7@6</span><span>8@7</span>`,
    );
    act(() => seen.near[1]?.());
    expect(container.innerHTML).toBe(
      '<span>1@0</span><span>2@1</span><span>3@2</span><span>4@3</span><span>5@4</span><span>6@5</span><span>7@6</span><span>8@7</span>',
    );
    expect(seen.near.length).toBe(2);
    expect(seen.stopped).toBe(2);
  });

  test('[TAILLI-BUS-U05] a new item at the end enters too, and the start of what is shown keeps its place (the anchor)', () => {
    const { seen, watch } = watcher();
    const { container, rerender } = render(<List items={numbers(8)} watch={watch} />);
    rerender(<List items={numbers(9)} watch={watch} />);
    expect(container.innerHTML).toBe(
      `${MARKER}<span>6@5</span><span>7@6</span><span>8@7</span><span>9@8</span>`,
    );
    expect(seen.stopped).toBe(0);
  });

  test('[TAILLI-BUS-U06] items that arrive after an empty start open at the end, and leaving stops the watch', () => {
    const { seen, watch } = watcher();
    const { container, rerender, unmount } = render(<List items={[]} watch={watch} />);
    rerender(<List items={numbers(5)} watch={watch} />);
    expect(container.innerHTML).toBe(`${MARKER}<span>3@2</span><span>4@3</span><span>5@4</span>`);
    unmount();
    expect(seen.stopped).toBe(1);
  });

  test('[TAILLI-BUS-U07] revealing the items above draws only them: the ones already shown are not drawn again', () => {
    const { seen, watch } = watcher();
    const drawn: number[] = [];
    const draw = (item: number) => {
      drawn.push(item);
      return <span>{item}</span>;
    };
    render(
      <TailList items={numbers(8)} keyOf={(item) => item} size={3} watch={watch}>
        {draw}
      </TailList>,
    );
    act(() => seen.near[0]?.());
    expect(drawn).toStrictEqual([6, 7, 8, 3, 4, 5]);
  });

  test('[TAILLI-BUS-U08] at the top, where the browser does not anchor, revealing scrolls down by what entered: what was seen stays in place', () => {
    const { seen, watch } = watcher();
    const { box, scroller } = scrolled(0);
    const { container } = render(
      <TailList
        items={numbers(8)}
        keyOf={(item) => item}
        scroller={scroller}
        size={3}
        watch={watch}
      >
        {(item) => <span>{item}</span>}
      </TailList>,
    );
    act(() => seen.near[0]?.());
    expect(container.querySelectorAll('span').length).toBe(6);
    expect(box.scrollTop).toBe(300);
  });

  test('[TAILLI-BUS-U09] away from the top, the browser keeps the place (scroll anchoring): revealing leaves the scroll as it was', () => {
    const { seen, watch } = watcher();
    const { box, scroller } = scrolled(250);
    const { container } = render(
      <TailList
        items={numbers(8)}
        keyOf={(item) => item}
        scroller={scroller}
        size={3}
        watch={watch}
      >
        {(item) => <span>{item}</span>}
      </TailList>,
    );
    act(() => seen.near[0]?.());
    expect(container.querySelectorAll('span').length).toBe(6);
    expect(box.scrollTop).toBe(250);
  });
});
