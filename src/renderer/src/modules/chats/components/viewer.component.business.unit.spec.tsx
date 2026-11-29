import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { ViewerComponent } from './viewer.component';

const images = [
  { chat: 'lider', path: 'attachments/um.png' },
  { chat: 'autor', path: 'attachments/dois.png' },
];

function mainAnswering(answer: unknown): unknown[] {
  const inputs: unknown[] = [];
  window.verbo = bridgeOf(verboContracts, (_channel, input) => {
    inputs.push(input);
    return Promise.resolve(answer);
  });
  return inputs;
}

describe('ViewerComponent', () => {
  test('[VIEWER-BUS-U01] shows the chosen image, of how many, and goes forward and back by the arrows and the keyboard, stopping at the ends', async () => {
    document.documentElement.lang = 'en';
    const inputs = mainAnswering(ok({ kind: 'image', mediaType: 'image/png', data: 'AAAA' }));
    const { container } = render(<ViewerComponent images={images} onClose={() => {}} start={0} />);
    const view = within(container);
    await waitFor(() => expect(view.getByRole('img').getAttribute('alt')).toBe('um.png'));
    expect(view.getByRole('dialog').getAttribute('aria-label')).toBe('Image 1 of 2');
    expect(view.getByRole('button', { name: 'Previous image' }).hasAttribute('disabled')).toBe(
      true,
    );
    fireEvent.click(view.getByRole('button', { name: 'Next image' }));
    await waitFor(() => expect(view.getByRole('img').getAttribute('alt')).toBe('dois.png'));
    expect(view.getByRole('button', { name: 'Next image' }).hasAttribute('disabled')).toBe(true);
    fireEvent.keyDown(view.getByRole('dialog'), { key: 'ArrowRight' });
    fireEvent.keyDown(view.getByRole('dialog'), { key: 'ArrowLeft' });
    await waitFor(() => expect(view.getByRole('img').getAttribute('alt')).toBe('um.png'));
    expect(inputs).toStrictEqual([
      { id: 'lider', path: 'attachments/um.png' },
      { id: 'autor', path: 'attachments/dois.png' },
      { id: 'lider', path: 'attachments/um.png' },
    ]);
  });

  test('[VIEWER-BUS-U02] one dot per image shows which one it is and jumps to another; closes by the button and by Escape, and says when the file cannot be read', async () => {
    document.documentElement.lang = 'en';
    mainAnswering(fail({ code: 'io-failed', message: 'sumiu' }));
    const asked: string[] = [];
    const { container } = render(
      <ViewerComponent images={images} onClose={() => asked.push('close')} start={1} />,
    );
    const view = within(container);
    await waitFor(() =>
      expect(view.getByText('Could not read the file.').textContent).toBe(
        'Could not read the file.',
      ),
    );
    const current = (): (string | null)[] =>
      ['Image 1 of 2', 'Image 2 of 2'].map((name) =>
        view.getByRole('button', { name }).getAttribute('aria-current'),
      );
    expect(current()).toStrictEqual([null, 'true']);
    fireEvent.click(view.getByRole('button', { name: 'Image 1 of 2' }));
    expect(current()).toStrictEqual(['true', null]);
    fireEvent.keyDown(view.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(asked).toStrictEqual(['close', 'close']);
  });
});
