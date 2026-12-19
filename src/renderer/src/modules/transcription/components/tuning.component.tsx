import { useRef, useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Switch } from '../../../design-system/primitives/switch.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Dictation, Tuning } from '../../../../../shared/schemas/transcription.schema';
import { useTuning } from '../hooks/use-tuning.hook';
import { useWording } from '../hooks/use-wording.hook';

/** Os tamanhos de pedaço oferecidos, em ms: de meio segundo a cinco. */
const CHUNKS: readonly number[] = [500, 1000, 1500, 2000, 3000, 4000, 5000];

/** Os tamanhos oferecidos, com o gravado quando é outro (escrito à mão no arquivo). */
function chunksOf(current: number): readonly number[] {
  return CHUNKS.includes(current)
    ? CHUNKS
    : [...CHUNKS, current].toSorted((one, other) => one - other);
}

/** As threads oferecidas: de 1 aos núcleos do servidor. */
function threadsOf(cores: number): readonly number[] {
  return Array.from({ length: cores }, (_, index) => index + 1);
}

/** As três linhas dos ajustes lidos: o pedaço, as threads e a supressão de ruído. */
function Rows({
  tuning,
  onChange,
}: {
  readonly tuning: Tuning;
  readonly onChange: (change: Partial<Dictation>) => void;
}): ReactElement {
  const wording = useWording().dictation;
  const { dictation, defaults, cores } = tuning;
  const thread = (count: number): string =>
    count === defaults.threads ? wording.standard(String(count)) : String(count);
  return (
    <>
      <SettingRow description={wording.chunkHint} title={wording.chunk}>
        <Dropdown
          items={chunksOf(dictation.chunk).map((chunk) => ({
            id: String(chunk),
            content: <Text inline>{wording.seconds(chunk)}</Text>,
          }))}
          label={wording.chunk}
          onChoose={(id) => onChange({ chunk: Number(id) })}
          selected={String(dictation.chunk)}
          value={<Text inline>{wording.seconds(dictation.chunk)}</Text>}
        />
      </SettingRow>
      <SettingRow description={wording.threadsHint(cores)} title={wording.threads}>
        <Dropdown
          items={threadsOf(cores).map((count) => ({
            id: String(count),
            content: <Text inline>{thread(count)}</Text>,
          }))}
          label={wording.threads}
          onChoose={(id) => onChange({ threads: Number(id) })}
          selected={String(dictation.threads)}
          value={<Text inline>{thread(dictation.threads)}</Text>}
        />
      </SettingRow>
      <SettingRow description={wording.noiseSuppressionHint} title={wording.noiseSuppression}>
        <Switch
          label={wording.noiseSuppression}
          on={dictation.noiseSuppression}
          onChange={(noiseSuppression) => onChange({ noiseSuppression })}
        />
      </SettingRow>
    </>
  );
}

/**
 * Os ajustes do ditado em Configurações → Transcrição, num cartão: de quanto em quanto o áudio vai ao
 * servidor, quantas threads da CPU o modelo de fala usa (até os núcleos do servidor, com o padrão
 * marcado) e se o microfone tira o ruído. Cada escolha grava na hora e vale no próximo ditado; um erro
 * de ler ou de gravar aparece na própria seção. As gravações vão uma depois da outra, cada uma sobre
 * a última escolha: trocar um ajuste e logo outro, antes da resposta, não desfaz o primeiro.
 */
export function TuningComponent(): ReactElement | null {
  const wording = useWording().dictation;
  const { state, save } = useTuning();
  const [error, setError] = useState<string | null>(null);
  /** Os ajustes da última escolha ainda gravando (`null`: nenhuma; valem os lidos). */
  const wanted = useRef<Dictation | null>(null);
  /** A última gravação pedida: a próxima só sai depois dela. */
  const saving = useRef<Promise<void>>(Promise.resolve());
  if (state.status === 'loading') return null;
  const change = (dictation: Dictation, part: Partial<Dictation>): void => {
    const next = { ...(wanted.current ?? dictation), ...part };
    wanted.current = next;
    const step = async (): Promise<void> => {
      setError(await save(next));
      if (wanted.current === next) wanted.current = null;
    };
    saving.current = saving.current.then(step, step);
  };
  const problem = state.status === 'failed' ? state.message : error;
  return (
    <Field title={wording.title}>
      <Card>
        {state.status === 'ready' && (
          <Rows onChange={(part) => change(state.tuning.dictation, part)} tuning={state.tuning} />
        )}
        {problem !== null && (
          <Row>
            <Text size="small" tone="danger">
              {problem}
            </Text>
          </Row>
        )}
      </Card>
    </Field>
  );
}
