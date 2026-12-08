import { useEffect, useState, type ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { useWording } from '../hooks/use-wording.hook';

/** Por quanto tempo o botão mostra que copiou, em milissegundos. */
const SHOWN = 1500;

/**
 * Copiar uma resposta inteira, como ela veio (em Markdown), para a área de transferência: um botão
 * pequeno embaixo da resposta que fecha o turno (ou da mensagem da pessoa), que mostra por um instante
 * que copiou.
 */
export function CopyComponent({
  text,
  label,
}: {
  readonly text: string;
  /** O que o botão copia, para quem não o vê (sem ele, a resposta). */
  readonly label?: string;
}): ReactElement {
  const wording = useWording();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), SHOWN);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <IconButton
      icon={copied ? 'ok' : 'copy'}
      label={copied ? wording.copied : (label ?? wording.copy)}
      onPress={() => {
        void navigator.clipboard.writeText(text).then(() => setCopied(true));
      }}
      shape="tiny"
    />
  );
}
