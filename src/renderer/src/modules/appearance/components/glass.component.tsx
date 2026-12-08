import type { ReactElement } from 'react';
import { mediaTypeSchema } from '../../../../../shared/schemas/chat.schema';
import type { Backdrop, Glass, Wallpaper } from '../../../../../shared/schemas/settings.schema';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import {
  FilePicker,
  type PickedFile,
} from '../../../design-system/primitives/file-picker.primitive';
import { Slider } from '../../../design-system/primitives/slider.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';

/** Os estilos prontos do vidro, o padrão primeiro: cada um é uma transparência e um desfoque. */
const STYLES = [
  { id: 'liquid', glass: { transparency: 55, blur: 60 } },
  { id: 'frosted', glass: { transparency: 35, blur: 100 } },
  { id: 'clear', glass: { transparency: 75, blur: 20 } },
  { id: 'off', glass: { transparency: 0, blur: 0 } },
] as const;

type Style = (typeof STYLES)[number]['id'] | 'custom';

const BACKDROPS = ['ascii', 'image', 'plain'] as const;

/** Os tipos de imagem que o fundo aceita (os mesmos das imagens de um chat). */
const ACCEPT = mediaTypeSchema.options.join(',');

/** A primeira imagem escolhida que o fundo aceita, pronta para guardar. */
function wallpaperOf(files: readonly PickedFile[]): Wallpaper | undefined {
  const [file] = files;
  const mediaType = mediaTypeSchema.safeParse(file?.type);
  return file && mediaType.success ? { mediaType: mediaType.data, data: file.data } : undefined;
}

export interface GlassProps {
  readonly glass: Glass;
  readonly backdrop: Backdrop;
  /** Mostra um vidro sem guardá-lo (enquanto arrasta). */
  readonly onPreview: (glass: Glass) => void;
  readonly onChoose: (glass: Glass) => void;
  readonly onBackdrop: (backdrop: Backdrop) => void;
  /** Uma imagem escolhida para o fundo. */
  readonly onWallpaper: (wallpaper: Wallpaper) => void;
}

/**
 * O vidro das janelas e o fundo atrás delas, em linhas de Card: o estilo (um dos prontos, ou
 * personalizado quando os níveis não batem com nenhum), a transparência e o desfoque (cada um um
 * controle de 0 a 100, que mostra na hora e guarda ao soltar) e o fundo, com o botão que escolhe
 * uma imagem para ele.
 */
export function GlassComponent({
  glass,
  backdrop,
  onPreview,
  onChoose,
  onBackdrop,
  onWallpaper,
}: GlassProps): ReactElement {
  const text = useText();
  const names: Readonly<Record<Style, string>> = {
    liquid: text.glassLiquid,
    frosted: text.glassFrosted,
    clear: text.glassClear,
    off: text.glassOff,
    custom: text.glassCustom,
  };
  const style: Style =
    STYLES.find(
      (one) => one.glass.transparency === glass.transparency && one.glass.blur === glass.blur,
    )?.id ?? 'custom';
  const backdrops: Readonly<Record<Backdrop, string>> = {
    ascii: text.backdropAscii,
    image: text.backdropImage,
    plain: text.backdropPlain,
  };
  return (
    <>
      <SettingRow description={text.glassHint} title={text.glass}>
        <Dropdown
          items={STYLES.map((one) => ({
            id: one.id,
            content: <Text inline>{names[one.id]}</Text>,
          }))}
          label={text.glass}
          onChoose={(id) => {
            const chosen = STYLES.find((one) => one.id === id);
            if (chosen) onChoose(chosen.glass);
          }}
          selected={style}
          value={<Text inline>{names[style]}</Text>}
        />
      </SettingRow>
      <SettingRow description={text.transparencyHint} title={text.transparency}>
        <Slider
          label={text.transparency}
          onChange={(transparency) => onPreview({ ...glass, transparency })}
          onCommit={(transparency) => onChoose({ ...glass, transparency })}
          value={glass.transparency}
        />
      </SettingRow>
      <SettingRow description={text.blurHint} title={text.blur}>
        <Slider
          disabled={glass.transparency === 0}
          label={text.blur}
          onChange={(blur) => onPreview({ ...glass, blur })}
          onCommit={(blur) => onChoose({ ...glass, blur })}
          value={glass.blur}
        />
      </SettingRow>
      <SettingRow description={text.backdropHint} title={text.backdrop}>
        <Dropdown
          items={BACKDROPS.map((id) => ({ id, content: <Text inline>{backdrops[id]}</Text> }))}
          label={text.backdrop}
          onChoose={(id) => onBackdrop(BACKDROPS.find((one) => one === id) ?? 'ascii')}
          selected={backdrop}
          value={<Text inline>{backdrops[backdrop]}</Text>}
        />
        <FilePicker
          accept={ACCEPT}
          icon="attach"
          label={text.wallpaperPick}
          onPick={(files) => {
            const picked = wallpaperOf(files);
            if (picked) onWallpaper(picked);
          }}
        />
      </SettingRow>
    </>
  );
}
