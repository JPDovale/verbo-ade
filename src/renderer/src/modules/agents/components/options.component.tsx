import type { ReactElement } from 'react';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';

export interface OptionsProps {
  readonly label: string;
  /** O nome de cada opção, nos textos (sem nome, o próprio id). */
  readonly names: Readonly<Record<string, string>>;
  readonly options: readonly string[];
  readonly selected: string;
  readonly onChoose: (id: string) => void;
  /** Numa linha de configuração (`field`) ou dentro da caixa de mensagem (`chip`). */
  readonly variant?: 'field' | 'chip';
  /** O título (e a frase) no topo da lista aberta, dizendo do que se trata a escolha. */
  readonly heading?: { readonly title: string; readonly hint?: string } | undefined;
}

/** Um seletor de opções com os nomes dos textos (um esforço, uma permissão, uma regra). */
export function OptionsComponent({
  label,
  names,
  options,
  selected,
  onChoose,
  variant = 'field',
  heading,
}: OptionsProps): ReactElement {
  const name = (id: string): string => names[id] ?? id;
  const chip = variant === 'chip';
  return (
    <Dropdown
      heading={heading}
      items={options.map((id) => ({ id, content: <Text inline>{name(id)}</Text> }))}
      label={label}
      onChoose={onChoose}
      selected={selected}
      value={
        <Text inline size={chip ? 'small' : 'body'} tone={chip ? 'muted' : 'default'}>
          {name(selected)}
        </Text>
      }
      variant={variant}
    />
  );
}
