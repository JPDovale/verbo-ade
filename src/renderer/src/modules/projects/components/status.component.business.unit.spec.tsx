import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { StatusComponent } from './status.component';

/** O nome e as classes do ponto que o StatusComponent desenha. */
function dotOf(element: ReturnType<typeof render>) {
  const svg = element.container.querySelector('svg');
  return { label: svg?.getAttribute('aria-label'), className: svg?.getAttribute('class') };
}

const DOT = 'size-2 shrink-0 fill-current';

describe('StatusComponent', () => {
  test('[STAT1-BUS-U01] running is the positive dot, failed the danger one, each named by the state', () => {
    document.documentElement.lang = 'en';
    expect(dotOf(render(<StatusComponent status="running" />))).toStrictEqual({
      label: 'running',
      className: `${DOT} text-positive`,
    });
    expect(dotOf(render(<StatusComponent status="failed" />))).toStrictEqual({
      label: 'failed',
      className: `${DOT} text-danger`,
    });
  });

  test('[STAT1-BUS-U02] preparing, starting and stopping pulse; stopped is the idle dot', () => {
    expect(dotOf(render(<StatusComponent status="preparing" />))).toStrictEqual({
      label: 'preparing',
      className: `${DOT} animate-pulse text-faint`,
    });
    expect(dotOf(render(<StatusComponent status="starting" />))).toStrictEqual({
      label: 'starting',
      className: `${DOT} animate-pulse text-faint`,
    });
    expect(dotOf(render(<StatusComponent status="stopping" />))).toStrictEqual({
      label: 'stopping',
      className: `${DOT} animate-pulse text-faint`,
    });
    expect(dotOf(render(<StatusComponent status="stopped" />))).toStrictEqual({
      label: 'stopped',
      className: `${DOT} text-faint`,
    });
  });

  test('[STAT1-BUS-U03] names the state in the language of the interface', () => {
    document.documentElement.lang = 'pt';
    expect(dotOf(render(<StatusComponent status="running" />))).toStrictEqual({
      label: 'no ar',
      className: `${DOT} text-positive`,
    });
    document.documentElement.lang = 'en';
  });
});
