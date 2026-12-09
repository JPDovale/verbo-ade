import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Backdrop, Glass, Wallpaper } from '../../../../../shared/schemas/settings.schema';
import { GlassComponent } from './glass.component';

/** O que a Aparência recebeu do componente, em ordem. */
interface Heard {
  readonly previewed: Glass[];
  readonly chosen: Glass[];
  readonly backdrops: Backdrop[];
  readonly wallpapers: Wallpaper[];
}

/** O componente com o vidro e o fundo dados, anotando o que ele pede. */
function shown(glass: Glass, backdrop: Backdrop = 'ascii') {
  const heard: Heard = { previewed: [], chosen: [], backdrops: [], wallpapers: [] };
  const { container } = render(
    <GlassComponent
      backdrop={backdrop}
      glass={glass}
      onBackdrop={(next) => heard.backdrops.push(next)}
      onChoose={(next) => heard.chosen.push(next)}
      onPreview={(next) => heard.previewed.push(next)}
      onWallpaper={(next) => heard.wallpapers.push(next)}
    />,
  );
  return { view: within(container), heard };
}

describe('GlassComponent', () => {
  test('[APGLAC-BUS-U01] with the default glass, shows Liquid Glass, both levels and the animated pulsar backdrop', () => {
    const { view } = shown({ transparency: 55, blur: 60 });
    expect(view.getByRole('button', { name: 'Glass' }).textContent).toBe('Liquid Glass (default)');
    expect(view.getByText('55%').tagName).toBe('SPAN');
    expect(view.getByText('60%').tagName).toBe('SPAN');
    expect(view.getByRole('button', { name: 'Background' }).textContent).toBe(
      'Pulsar in ASCII art (animated)',
    );
  });

  test('[APGLAC-BUS-U02] levels that match no ready style are Custom', () => {
    const { view } = shown({ transparency: 42, blur: 60 });
    expect(view.getByRole('button', { name: 'Glass' }).textContent).toBe('Custom');
  });

  test('[APGLAC-BUS-U03] choosing a ready style hands its levels over', () => {
    const { view, heard } = shown({ transparency: 55, blur: 60 });
    fireEvent.click(view.getByRole('button', { name: 'Glass' }));
    fireEvent.click(view.getByRole('button', { name: 'Off (solid windows)' }));
    expect(heard.chosen).toStrictEqual([{ transparency: 0, blur: 0 }]);
  });

  test('[APGLAC-BUS-U04] dragging a level shows it at once, and letting go keeps it with the other level', () => {
    const { view, heard } = shown({ transparency: 55, blur: 60 });
    const transparency = view.getByRole('slider', { name: 'Transparency' });
    fireEvent.change(transparency, { target: { value: '70' } });
    expect(heard.previewed).toStrictEqual([{ transparency: 70, blur: 60 }]);
    const blur = view.getByRole('slider', { name: 'Blur' });
    fireEvent.pointerUp(blur);
    expect(heard.chosen).toStrictEqual([{ transparency: 55, blur: 60 }]);
  });

  test('[APGLAC-BUS-U05] with solid windows the blur has no effect and stays still', () => {
    const { view } = shown({ transparency: 0, blur: 0 });
    const blur = view.getByRole('slider', { name: 'Blur' });
    expect(blur instanceof HTMLInputElement && blur.disabled).toBe(true);
  });

  test('[APGLAC-BUS-U06] choosing the plain backdrop hands it over', () => {
    const { view, heard } = shown({ transparency: 55, blur: 60 });
    fireEvent.click(view.getByRole('button', { name: 'Background' }));
    fireEvent.click(view.getByRole('button', { name: 'Plain (theme colour)' }));
    expect(heard.backdrops).toStrictEqual(['plain']);
  });

  test('[APGLAC-BUS-U07] choosing an image hands it over as the wallpaper, and a file that is not an image is left out', async () => {
    const { view, heard } = shown({ transparency: 55, blur: 60 });
    const picker = view.getByLabelText('Choose a background image');
    const image = new File([new Uint8Array([137, 80, 78, 71])], 'ceu.png', { type: 'image/png' });
    fireEvent.change(picker, { target: { files: [image] } });
    await waitFor(() =>
      expect(heard.wallpapers).toStrictEqual([{ mediaType: 'image/png', data: 'iVBORw==' }]),
    );
    const text = new File(['oi'], 'nota.txt', { type: 'text/plain' });
    fireEvent.change(picker, { target: { files: [text] } });
    await waitFor(() => expect(heard.wallpapers).toHaveLength(1));
  });
});
