import type { ReactElement } from 'react';
import { Console } from '../../../design-system/primitives/console.primitive';
import { useOutput, type Source } from '../hooks/use-output.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * Uma saída numa tela de terminal, só de leitura: a da aplicação de um sandbox ou a de uma execução
 * de testes. Com `mark`, abre na linha que começa assim.
 */
export function OutputComponent({
  source,
  label,
  mark,
}: {
  readonly source: Source;
  readonly label?: string | undefined;
  readonly mark?: string | undefined;
}): ReactElement {
  const wording = useWording();
  const connect = useOutput(source);
  return <Console connect={connect} label={label ?? wording.output} mark={mark} />;
}
