import { z } from 'zod';
import { hostStatusSchema } from '../schemas/host.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

/**
 * O servidor em si: como ele está e reiniciar (para carregar o código novo depois de uma
 * atualização, só sem turno rodando).
 */
export const hostContract = defineContract('host', {
  status: { input: z.strictObject({}), output: hostStatusSchema },
  restart: { input: z.strictObject({}), output: z.strictObject({ restarting: z.boolean() }) },
});

/**
 * O que o processo principal avisa da conexão com o servidor: `restored`, ela voltou (ou começou).
 * Os eventos do tempo em que ela esteve fora se perderam: quem mostra algo relê (a reconciliação).
 * `unreachable`, ela desistiu de esperar o servidor (as tentativas se esgotaram): quem mostra relê, e
 * a leitura falha com `server-unreachable`, o erro a mostrar no lugar do carregamento.
 */
export const hostEvents = defineEvents('host', {
  restored: z.strictObject({}),
  unreachable: z.strictObject({}),
});
