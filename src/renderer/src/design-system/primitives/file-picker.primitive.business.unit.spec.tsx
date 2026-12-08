import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { FilePicker, type PickedFile } from './file-picker.primitive';

const LOOK =
  'no-drag flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-faint transition-colors hover:bg-line hover:text-text aria-disabled:pointer-events-none aria-disabled:opacity-40';

describe('FilePicker', () => {
  test('[FILEPK-BUS-U01] is an icon button over a hidden file field, named by the label, taking several files of the accepted types', () => {
    const { container } = render(
      <FilePicker accept="image/png" icon="attach" label="Anexar" onPick={() => {}} />,
    );
    const button = container.firstElementChild;
    expect(button?.tagName).toBe('LABEL');
    expect(button?.className).toBe(LOOK);
    expect(button?.getAttribute('title')).toBe('Anexar');
    expect(button?.querySelector('svg')?.getAttribute('data-icon')).toBe('attach');
    const field = within(container).getByLabelText('Anexar');
    expect(field.outerHTML).toBe(
      '<input accept="image/png" aria-label="Anexar" class="hidden" multiple="" type="file">',
    );
  });

  test('[FILEPK-BUS-U02] hands over the chosen files already read, in base64 without the data prefix', async () => {
    const picked: (readonly PickedFile[])[] = [];
    const { container } = render(
      <FilePicker
        accept="image/png"
        icon="attach"
        label="Anexar"
        onPick={(files) => picked.push(files)}
      />,
    );
    const file = new File(['oi'], 'a.png', { type: 'image/png' });
    fireEvent.change(within(container).getByLabelText('Anexar'), { target: { files: [file] } });
    await waitFor(() =>
      expect(picked).toStrictEqual([[{ name: 'a.png', type: 'image/png', data: 'b2k=' }]]),
    );
  });

  test('[FILEPK-BUS-U03] disabled, the field takes nothing', () => {
    const { container } = render(
      <FilePicker accept="image/png" disabled icon="attach" label="Anexar" onPick={() => {}} />,
    );
    expect(container.firstElementChild?.getAttribute('aria-disabled')).toBe('true');
    expect(within(container).getByLabelText('Anexar').hasAttribute('disabled')).toBe(true);
  });
});
