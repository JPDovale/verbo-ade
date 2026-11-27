import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Cluster } from './cluster.primitive';

/** As posições dos desenhos no quadradinho, na ordem. */
function slotsOf(container: HTMLElement) {
  return Array.from(container.firstElementChild?.children ?? []).map((slot) => slot.className);
}

describe('Cluster', () => {
  test('[CLUSTE-BUS-U01] is a small square: one drawing in the middle, two on the diagonal', () => {
    const one = render(<Cluster items={[<b key="a">a</b>]} />).container;
    expect(one.firstElementChild?.className).toBe('relative size-9 shrink-0');
    expect(slotsOf(one)).toStrictEqual(['absolute flex inset-0 m-auto']);
    const two = render(<Cluster items={[<b key="a">a</b>, <b key="b">b</b>]} />).container;
    expect(slotsOf(two)).toStrictEqual([
      'absolute flex left-0 top-0',
      'absolute flex right-0 bottom-0',
    ]);
  });

  test('[CLUSTE-BUS-U02] three make a triangle, four fill the corners', () => {
    const three = render(
      <Cluster items={[<b key="a">a</b>, <b key="b">b</b>, <b key="c">c</b>]} />,
    ).container;
    expect(slotsOf(three)).toStrictEqual([
      'absolute flex left-1/2 top-0 -translate-x-1/2',
      'absolute flex left-0 bottom-0',
      'absolute flex right-0 bottom-0',
    ]);
    const four = render(
      <Cluster items={[<b key="a">a</b>, <b key="b">b</b>, <b key="c">c</b>, <b key="d">d</b>]} />,
    ).container;
    expect(slotsOf(four)).toHaveLength(4);
  });

  test('[CLUSTE-BUS-U03] with more, three drawings and the number of the others in the last corner', () => {
    const { container } = render(
      <Cluster
        items={[<b key="a">a</b>, <b key="b">b</b>, <b key="c">c</b>, <b key="d">d</b>]}
        more={2}
      />,
    );
    expect(container.textContent).toBe('abc+2');
    expect(slotsOf(container)[3]).toBe(
      'absolute flex size-5 items-center justify-center rounded-full bg-line text-xs font-medium text-muted right-0 bottom-0',
    );
  });
});
