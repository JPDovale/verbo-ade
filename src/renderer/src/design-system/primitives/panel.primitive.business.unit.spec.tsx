import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Panel } from './panel.primitive';

const COLUMN =
  '<div class="mx-auto flex w-full max-w-2xl flex-col gap-5 motion-safe:animate-enter">';

describe('Panel', () => {
  test('[PANEL-BUS-U01] is the content of a window, scrolling on its own, in a reading column that enters with the app transition', () => {
    const { container } = render(
      <Panel>
        <span>um</span>
        <span>dois</span>
      </Panel>,
    );
    expect(container.innerHTML).toBe(
      `<main class="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-5">${COLUMN}<span>um</span><span>dois</span></div></main>`,
    );
  });

  test('[PANEL-BUS-U02] centered, puts the content in the middle of the window on both axes', () => {
    const { container } = render(
      <Panel layout="centered">
        <span>bem-vindo</span>
      </Panel>,
    );
    expect(container.querySelector('main')?.className).toBe(
      'flex min-w-0 flex-1 items-center justify-center overflow-x-hidden overflow-y-auto px-6 py-5',
    );
  });
});
