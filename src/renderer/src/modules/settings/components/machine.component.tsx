import { useRef, useState, type ReactElement } from 'react';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { MachineLimits } from '../../../../../shared/schemas/machine.schema';
import { useLimits } from '../hooks/use-limits.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * Os limites da página, na ordem dela, com os números oferecidos (todos no intervalo de cada um) e se
 * o limite pode ficar vazio (os comandos em background têm sempre um número).
 */
const KINDS = [
  { id: 'tests', hint: 'testsHint', choices: [1, 2, 3, 4, 6, 8], free: true },
  { id: 'sandboxes', hint: 'sandboxesHint', choices: [1, 2, 3, 4, 6, 8], free: true },
  { id: 'commands', hint: 'commandsHint', choices: [1, 2, 4, 8, 16, 32, 64], free: true },
  { id: 'background', hint: 'backgroundHint', choices: [1, 2, 4, 8, 16, 32], free: false },
] as const;

type Kind = (typeof KINDS)[number];

/** A escolha de "sem limite". */
const NONE = 'none';

/**
 * As escolhas de um limite: sem limite (quando ele pode ficar vazio) e os números (com o gravado,
 * quando é outro).
 */
function choicesOf(kind: Kind, current: number | null): string[] {
  const numbers = new Set<number>(current === null ? kind.choices : [...kind.choices, current]);
  const sorted = [...numbers].toSorted((one, other) => one - other).map(String);
  return kind.free ? [NONE, ...sorted] : sorted;
}

/**
 * Um limite numa linha do cartão: o nome e a frase, e "Sem limite" ou um número, gravado ao mudar. Um
 * limite que o servidor não manda (os comandos em background, de um servidor mais velho) não aparece.
 */
function Limit({
  kind,
  limits,
  onChoose,
}: {
  readonly kind: Kind;
  readonly limits: MachineLimits;
  readonly onChoose: (limit: number | null) => void;
}): ReactElement | null {
  const wording = useWording();
  const current = limits[kind.id];
  if (current === undefined) return null;
  const name = (id: string): string => (id === NONE ? wording.machine.none : id);
  const label = wording.machine[kind.id];
  return (
    <SettingRow description={wording.machine[kind.hint]} title={label}>
      <Dropdown
        items={choicesOf(kind, current).map((id) => ({
          id,
          content: <Text inline>{name(id)}</Text>,
        }))}
        label={label}
        onChoose={(id) => onChoose(id === NONE ? null : Number(id))}
        selected={current === null ? NONE : String(current)}
        value={<Text inline>{name(current === null ? NONE : String(current))}</Text>}
      />
    </SettingRow>
  );
}

/**
 * A página Máquina: um cartão com a frase do que ela é, no topo, e uma linha para cada limite
 * (execuções de testes, sandboxes no ar, comandos da fila e comandos em background, somando todos os
 * projetos), como as preferências de Aparência. Cada um é "Sem limite" ou um número (os comandos em
 * background, sempre um número; sem eles na resposta do servidor, a linha não aparece), gravado ao
 * mudar; um erro de gravação aparece numa linha embaixo. As gravações vão uma depois da outra, cada
 * uma sobre a última escolha: trocar um limite e logo outro, antes da resposta, não desfaz o
 * primeiro.
 */
export function MachineComponent(): ReactElement {
  const wording = useWording();
  const { state, save } = useLimits();
  const [error, setError] = useState<string | null>(null);
  /** Os limites da última escolha ainda gravando (`null`: nenhuma; valem os lidos). */
  const wanted = useRef<MachineLimits | null>(null);
  /** A última gravação pedida: a próxima só sai depois dela. */
  const saving = useRef<Promise<void>>(Promise.resolve());
  if (state.status === 'loading')
    return (
      <Text size="small" tone="faint">
        {wording.machine.loading}
      </Text>
    );
  if (state.status === 'failed')
    return (
      <Text size="small" tone="danger">
        {state.message}
      </Text>
    );
  const { limits } = state;
  const choose = (id: Kind['id'], limit: number | null): void => {
    const next = { ...(wanted.current ?? limits), [id]: limit };
    wanted.current = next;
    const step = async (): Promise<void> => {
      setError(await save(next));
      if (wanted.current === next) wanted.current = null;
    };
    saving.current = saving.current.then(step, step);
  };
  return (
    <Card>
      <Row>
        <Text size="small" tone="muted">
          {wording.machine.intro}
        </Text>
      </Row>
      {KINDS.map((kind) => (
        <Limit
          key={kind.id}
          kind={kind}
          limits={limits}
          onChoose={(limit) => {
            choose(kind.id, limit);
          }}
        />
      ))}
      {error !== null && (
        <Row>
          <Text size="small" tone="danger">
            {error}
          </Text>
        </Row>
      )}
    </Card>
  );
}
