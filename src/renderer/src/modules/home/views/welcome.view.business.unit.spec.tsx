import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';

import { ok } from '../../../../../shared/kernel/result';
import imagoMark from '../../../assets/imago.svg';
import { WelcomeView } from './welcome.view';

/** A ponte de verdade, com o processo principal respondendo sempre `answer`. */
function answering(answer: Promise<unknown>) {
  return bridgeOf(imagoContracts, () => answer);
}

describe('WelcomeView', () => {
  test('[WELCOM-BUS-U01] shows the name of the app and the versions of the runtime', async () => {
    window.imago = answering(Promise.resolve(ok({ electron: '44', chrome: '140', node: '24' })));
    const { container } = render(<WelcomeView />);
    const view = within(container);
    expect(container.firstChild?.nodeName).toBe('MAIN');
    expect(view.getByRole('main').childNodes).toHaveLength(2);
    expect(view.getByAltText('Imago ADE').getAttribute('src')).toBe(imagoMark);
    expect(view.getByText('Imago ADE').className).toBe('text-sm font-semibold text-muted');
    expect((await view.findAllByRole('listitem')).map((item) => item.textContent)).toStrictEqual([
      'Electron v44',
      'Chromium v140',
      'Node v24',
    ]);
  });

  test('[WELCOM-BUS-U02] titles the screen with "desenvolvimento" highlighted in the accent tone', () => {
    window.imago = answering(Promise.resolve(ok({ electron: '44', chrome: '140', node: '24' })));
    const view = within(render(<WelcomeView />).container);
    const highlight = view.getByText('desenvolvimento');
    expect(highlight.nodeName).toBe('SPAN');
    expect(highlight.className).toBe(
      'bg-linear-315 from-accent-strong from-55% to-accent bg-clip-text text-transparent',
    );
    expect(highlight.parentElement?.textContent).toBe('Agentes no centro do desenvolvimento');
    expect(highlight.parentElement?.className).toBe(
      'px-3 py-4 text-center text-3xl font-bold max-md:text-xl text-text',
    );
  });

  test('[WELCOM-BUS-U03] tells, in a muted tone, which key opens the DevTools', () => {
    window.imago = answering(Promise.resolve(ok({ electron: '44', chrome: '140', node: '24' })));
    const view = within(render(<WelcomeView />).container);
    const key = view.getByText('F12');
    expect(key.nodeName).toBe('CODE');
    expect(key.parentElement?.textContent).toBe('Pressione F12 para abrir o DevTools');
    expect(key.parentElement?.className).toBe('text-base font-semibold text-muted');
  });
});
