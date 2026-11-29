import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useViewer } from '../hooks/use-viewer.hook';
import { PictureComponent } from './picture.component';

/** A ponte de verdade, com o processo principal respondendo por canal. */
function mainAnswering(answers: Record<string, unknown>): void {
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
}

/** A imagem numa conversa que diz como abrir o visualizador. */
function Opening({ asked }: { readonly asked: string[] }) {
  const { Provider } = useViewer();
  return (
    <Provider value={(chat, path) => void asked.push(`${chat}/${path}`)}>
      <PictureComponent chat="ola" path="attachments/print.png" />
    </Provider>
  );
}

describe('PictureComponent', () => {
  test('[CHPICC-BUS-U01] loads the image from the chat folder and shows it whole, named by its file', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'chats:file': ok({ kind: 'image', mediaType: 'image/png', data: 'iVBO' }) });
    const { container } = render(<PictureComponent chat="ola" path="attachments/print.png" />);
    expect(container.textContent).toBe('Loading…');
    const image = await within(container).findByRole('img');
    expect(image.outerHTML).toBe(
      '<img alt="print.png" class="max-h-80 max-w-full rounded-lg object-contain" draggable="false" src="data:image/png;base64,iVBO">',
    );
  });

  test('[CHPICC-BUS-U02] an image that cannot be read says so', async () => {
    mainAnswering({ 'chats:file': fail({ code: 'not-found', message: 'não existe' }) });
    const { container } = render(<PictureComponent chat="ola" path="attachments/x.png" />);
    const message = await within(container).findByText('Could not read the file.');
    expect(message.className).toBe('text-xs text-danger');
  });

  test('[CHPICC-BUS-U90] inside a conversation with a viewer, pressing the image opens it there', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'chats:file': ok({ kind: 'image', mediaType: 'image/png', data: 'iVBO' }) });
    const asked: string[] = [];
    const { container } = render(<Opening asked={asked} />);
    fireEvent.click(await within(container).findByRole('button', { name: 'View print.png' }));
    expect(asked).toStrictEqual(['ola/attachments/print.png']);
  });
});
