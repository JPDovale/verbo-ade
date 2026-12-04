import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da saúde de um sandbox: os pontos das portas conferidas e o do sandbox sem uma. */
interface HealthWording {
  /** O ponto de uma porta conferida que responde, e o de uma que não. */
  readonly answers: string;
  readonly silent: string;
  /** O ponto do sandbox no ar com uma porta conferida sem responder. */
  readonly unhealthy: string;
}

const WORDINGS: Readonly<Record<Language, HealthWording>> = {
  en: {
    answers: 'answering',
    silent: 'not answering',
    unhealthy: 'running, a service is not answering',
  },
  pt: {
    answers: 'respondendo',
    silent: 'sem resposta',
    unhealthy: 'no ar, com um serviço sem resposta',
  },
};

/** Os textos da saúde dos sandboxes, no idioma da interface (o mesmo do useText). */
export function useHealthWording(): HealthWording {
  return WORDINGS[useText().locale];
}
