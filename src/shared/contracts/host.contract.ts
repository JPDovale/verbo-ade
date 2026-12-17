import { z } from 'zod';
import { hostStatusSchema, releaseVersionSchema, upgradeSchema } from '../schemas/host.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

/**
 * O servidor em si: como ele está e reiniciar (para carregar o código novo depois de uma
 * atualização, só sem turno rodando).
 *
 * `upgrade` (só no servidor sem interface): instala, ao lado da que roda, a versão pedida pela
 * interface conectada (o pacote da release dela, conferido pelo SHA-256), sem reiniciar; o
 * reinício é o `restart`. Começa a sincronização, ou se junta à que está andando para a mesma
 * versão, e devolve como ela está agora.
 */
export const hostContract = defineContract('host', {
  status: { input: z.strictObject({}), output: hostStatusSchema },
  restart: { input: z.strictObject({}), output: z.strictObject({ restarting: z.boolean() }) },
  upgrade: { input: z.strictObject({ version: releaseVersionSchema }), output: upgradeSchema },
});

/**
 * O que o processo principal avisa da conexão com o servidor: `restored`, ela voltou (ou começou).
 * Os eventos do tempo em que ela esteve fora se perderam: quem mostra algo relê (a reconciliação).
 * `unreachable`, ela desistiu de esperar o servidor (as tentativas se esgotaram): quem mostra relê, e
 * a leitura falha com `server-unreachable`, o erro a mostrar no lugar do carregamento.
 *
 * `upgrading` vem do servidor: a sincronização mudou de fase, ou andou (no máximo uma vez por
 * segundo).
 */
export const hostEvents = defineEvents('host', {
  restored: z.strictObject({}),
  unreachable: z.strictObject({}),
  upgrading: upgradeSchema,
});
