import { useState } from 'react';
import type { Ask } from '../../../../../shared/schemas/chat.schema';

type Question = Extract<Ask, { kind: 'questions' }>['questions'][number];

export interface Answers {
  /** As opções escolhidas em cada pergunta (pelo texto dela). */
  readonly chosen: Readonly<Record<string, readonly string[]>>;
  /** A resposta escrita em cada pergunta, fora das opções. */
  readonly other: Readonly<Record<string, string>>;
  /** Escolhe (ou, com várias, alterna) uma opção da pergunta; escolher limpa a resposta escrita. */
  readonly choose: (question: Question, label: string) => void;
  /** Escreve a resposta fora das opções; escrever limpa as escolhidas. */
  readonly write: (question: Question, text: string) => void;
  /** A resposta de cada pergunta, pelo texto dela (as opções separadas por vírgula). */
  readonly answers: Readonly<Record<string, string>>;
  /** Toda pergunta tem resposta. */
  readonly complete: boolean;
}

/** As respostas da pessoa às perguntas do assistente, enquanto ela escolhe. */
export function useAnswers(questions: readonly Question[]): Answers {
  const [chosen, setChosen] = useState<Readonly<Record<string, readonly string[]>>>({});
  const [other, setOther] = useState<Readonly<Record<string, string>>>({});
  const answers = Object.fromEntries(
    questions.map((item) => {
      const written = other[item.question]?.trim() ?? '';
      const picked = chosen[item.question] ?? [];
      return [item.question, written === '' ? picked.join(', ') : written];
    }),
  );
  return {
    chosen,
    other,
    choose: (question, label) => {
      const current = chosen[question.question] ?? [];
      const toggled = current.includes(label)
        ? current.filter((item) => item !== label)
        : [...current, label];
      setChosen({ ...chosen, [question.question]: question.multiSelect ? toggled : [label] });
      setOther({ ...other, [question.question]: '' });
    },
    write: (question, text) => {
      setOther({ ...other, [question.question]: text });
      setChosen({ ...chosen, [question.question]: [] });
    },
    answers,
    complete: Object.values(answers).every((answer) => answer !== ''),
  };
}
