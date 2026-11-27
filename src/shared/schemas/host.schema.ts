import { z } from 'zod';
import { serverInfoSchema } from './wire.schema';

/**
 * O acesso pela rede: desligado por padrão (só o socket local da própria máquina). Ligado, o
 * servidor escuta no endereço e na porta dados (o da rede privada, de preferência), e toda conexão
 * de lá precisa de um token de máquina pareada.
 */
export const networkSchema = z.strictObject({
  enabled: z.boolean(),
  host: z.string().trim().min(1).max(255),
  port: z.number().int().min(1).max(65_535),
});

/** O certificado e a chave (caminhos de arquivos PEM) do TLS do acesso pela rede. */
const tlsSchema = z.strictObject({ cert: z.string().min(1), key: z.string().min(1) });

/**
 * `server.json` da pasta privada: o id e o nome do servidor, o acesso pela rede e o TLS dele (sem
 * TLS, o tráfego conta com a rede privada para ser cifrado, como uma VPN em malha).
 */
export const hostFileSchema = z.strictObject({
  version: z.literal(1),
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  network: networkSchema,
  tls: tlsSchema.nullable(),
});

/** Um código de pareamento: vale até o instante dado (em milissegundos desde 1970). */
const codeSchema = z.strictObject({ code: z.string().min(1), until: z.number() });

/** `pairings.json` da pasta privada: os códigos ainda não usados (a linha de comando também cria). */
export const codesFileSchema = z.strictObject({
  version: z.literal(1),
  codes: z.array(codeSchema),
});

/** Como está o servidor: quem é, se tem turno rodando e o acesso pela rede (com ou sem TLS). */
export const hostStatusSchema = z.strictObject({
  server: serverInfoSchema,
  protocol: z.number().int(),
  busy: z.boolean(),
  network: networkSchema.extend({ tls: z.boolean() }),
});

/** Uma máquina pareada com o servidor: o token dela fica no cofre, nunca aqui. */
export const deviceSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  paired: z.iso.datetime(),
  seen: z.iso.datetime().nullable(),
});

/** `devices.json` da pasta privada: as máquinas pareadas. */
export const devicesFileSchema = z.strictObject({
  version: z.literal(1),
  devices: z.array(deviceSchema),
});

/** Um servidor que a interface conhece: o local (sem endereço) ou um remoto, pareado. */
export const serverProfileSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  /** `ws://host:porta` ou `wss://host:porta`; nenhum: o servidor desta máquina. */
  address: z.string().nullable(),
});

/** `servers.json` da interface: os servidores conhecidos e o que ela usa agora. */
export const serversFileSchema = z.strictObject({
  version: z.literal(1),
  active: z.string().min(1),
  servers: z.array(serverProfileSchema),
});

/**
 * Como subir o servidor de fora (o serviço do sistema): o executável, os argumentos e o ambiente.
 */
const commandSchema = z.strictObject({
  exec: z.string().min(1),
  args: z.array(z.string()),
  env: z.record(z.string(), z.string()),
});

/** Como a interface está com um servidor. */
export const linkStateSchema = z.enum(['connected', 'connecting', 'offline', 'refused']);

export type Network = z.infer<typeof networkSchema>;
export type HostFile = z.infer<typeof hostFileSchema>;
export type Tls = z.infer<typeof tlsSchema>;
export type Code = z.infer<typeof codeSchema>;
export type HostStatus = z.infer<typeof hostStatusSchema>;
export type Device = z.infer<typeof deviceSchema>;
export type ServersFile = z.infer<typeof serversFileSchema>;
export type LinkState = z.infer<typeof linkStateSchema>;
export type Command = z.infer<typeof commandSchema>;
