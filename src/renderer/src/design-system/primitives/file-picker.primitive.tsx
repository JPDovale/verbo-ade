import type { ReactElement } from 'react';
import { Icon, type IconName } from './icon.primitive';

/** Um arquivo escolhido: o nome, o tipo e os bytes em base64 (sem o prefixo `data:`). */
export interface PickedFile {
  readonly name: string;
  readonly type: string;
  readonly data: string;
}

export interface FilePickerProps {
  readonly icon: IconName;
  /** O que o botão faz, para quem não vê o ícone (e na dica ao passar o mouse). */
  readonly label: string;
  /** Os tipos aceitos, como no `accept` do campo (`image/png,image/jpeg`). */
  readonly accept: string;
  readonly onPick: (files: readonly PickedFile[]) => void;
  readonly disabled?: boolean;
}

/** Lê o arquivo inteiro como base64. */
function read(file: File): Promise<PickedFile> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      resolve({ name: file.name, type: file.type, data: url.slice(url.indexOf(',') + 1) });
    });
    reader.readAsDataURL(file);
  });
}

/**
 * Um botão só com ícone, no jeito dos da linha (IconButton pequeno), que abre a escolha de arquivos
 * do sistema e entrega os escolhidos já lidos. Escolher o mesmo arquivo de novo funciona.
 */
export function FilePicker({
  icon,
  label,
  accept,
  onPick,
  disabled = false,
}: FilePickerProps): ReactElement {
  return (
    <label
      aria-disabled={disabled}
      className="no-drag flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-faint transition-colors hover:bg-line hover:text-text aria-disabled:pointer-events-none aria-disabled:opacity-40"
      title={label}
    >
      <Icon name={icon} size="small" />
      <input
        accept={accept}
        aria-label={label}
        className="hidden"
        disabled={disabled}
        multiple
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          void Promise.all(files.map(read)).then(onPick);
        }}
        type="file"
      />
    </label>
  );
}
