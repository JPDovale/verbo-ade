# Transcrição de voz

A pessoa dita no chat em vez de digitar: clica no microfone da caixa de mensagem e fala. Enquanto ela fala, o texto de cada trecho que o servidor já ouviu aparece na caixa, no ponto do cursor, apagado (provisório), e a caixa fica só leitura. Ao parar, o texto final toma o lugar do provisório e a caixa destrava para ela revisar e enviar; cancelar devolve a caixa como estava. Tudo roda nesta máquina, sem mandar o áudio para lugar nenhum.

## O modelo

O **Parakeet TDT 0.6B v3** da NVIDIA (25 línguas europeias, português entre elas), exportado para ONNX e quantizado em int8 pelo [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). Roda na CPU, pelo addon nativo `sherpa-onnx-node`, no servidor (Node puro), com metade dos núcleos da máquina, até 4.

- **Download:** o modelo não vem com o app (são uns 640 MB). Em Configurações → Transcrição, o botão **Baixar** busca os quatro arquivos de uma revisão fixa do repositório no Hugging Face. Cada um vai para um temporário ao lado do destino e só é renomeado inteiro e com o SHA-256 conferido. O andamento aparece na mesma tela. Um servidor que reinicia no meio do download recomeça só o arquivo que faltava.
- **Onde fica:** `<pasta privada>/models/parakeet-tdt-0.6b-v3-int8/`.
- **Memória:** o modelo começa a carregar quando uma gravação começa (com ele baixado), em segundo plano, e cada pedaço que chega da gravação no ar o mantém na memória. Ele sai 3 minutos depois do último uso (o último pedaço ou o fim da última transcrição), nunca no meio de uma (ele ocupa quase 1 GB).
- **Uma decodificação por vez:** o servidor inteiro tem um só modelo na memória e ouve um trecho de cada vez, com o mesmo teto de núcleos: o trecho ouvido durante a gravação, o resto ao parar e a transcrição de uma gravação antiga entram na mesma fila. A gravação parada não deixa trabalho nenhum em segundo plano.
- **Áudio longo:** o modelo ouve trechos de até 25 s. Cada corte cai no momento mais quieto entre 15 s e 25 s do começo do trecho, para não partir uma palavra no meio.

## A gravação

```
[interface] microfone (16 kHz, mono) ──a cada 2 s──▶ transcription:append ──▶ disco
                                                          └──▶ trecho em aberto ──passou de 25 s──▶ modelo (em segundo plano)
                                                                         └──▶ transcription:heard ──▶ texto provisório na caixa
            parar ──▶ transcription:transcribe ──▶ só o último trecho ──▶ texto final na caixa da mensagem
            cancelar ──▶ transcription:cancel ──▶ gravação interrompida (o áudio fica no disco)
```

1. `transcription:start` cria a gravação. Uma que ainda estava gravando (o app fechou no meio) fica **interrompida**. Com o modelo baixado, ele começa a carregar em segundo plano; a gravação não espera por ele.
2. O microfone grava PCM de 16 bits, 16 kHz, mono. A cada 2 s, um pedaço vai ao servidor (`transcription:append`), que o grava no disco na hora, um arquivo por pedaço.
3. Enquanto grava, o servidor junta cada pedaço gravado ao fim do trecho em aberto, na memória. Quando o trecho passa de 25 s, ele fecha no momento mais quieto, no mesmo lugar em que o áudio inteiro seria cortado, e vai ao modelo em segundo plano; o seguinte espera esse voltar. O texto de cada trecho fica na memória, e o servidor avisa (`transcription:heard`) todo o texto ouvido da gravação até ali.
4. A caixa da mensagem do chat onde o ditado começou se parte no cursor quando a pessoa clica no microfone (uma seleção fica, e o texto entra depois dela; sem cursor conhecido, no fim). Cada aviso do servidor põe o texto ouvido ali, no lugar do anterior, apagado, com um espaço de cada lado só onde o vizinho não é espaço em branco. Do clique até o texto final entrar, a caixa fica só leitura (digitar, colar e soltar não mudam nada) e o envio fica desligado. Um trecho que o modelo não conseguiu ouvir não muda o que a caixa mostra: o texto final, que ouve tudo de novo, o substitui.
5. Ao parar, o último pedaço vai e `transcription:transcribe` espera o trecho que o modelo está ouvindo e ouve só o resto (os trechos que esperavam e o último, de até 25 s): a espera não cresce com a duração do ditado. O texto é o mesmo de ouvir tudo de uma vez e toma o lugar do provisório, com o texto de antes e de depois do cursor intacto; a caixa destrava. Nada é enviado sozinho.

**Cancelar.** Gravando, o botão ao lado do de parar cancela o ditado: a caixa volta na hora como estava, destravada, e o áudio que faltava vai ao servidor antes de `transcription:cancel`, que esquece o que se ouviu e deixa a gravação **interrompida**, com o áudio todo no disco. Trocar o chat da aba no meio da gravação, ou fechar a aba ou a janela, faz o mesmo. A gravação pertence à caixa que a começou: uma aba escondida continua recebendo o texto dela, e outra caixa não recebe nada. Fechada no meio da transcrição, nada se cancela: o servidor termina, e o texto fica na gravação.

O que se ouviu durante a gravação só vale se bate com o disco: os mesmos pedaços que estão em `chunks/`, sem nenhum repetido ou fora de ordem e sem erro do modelo no meio. Senão (e também com o servidor que reiniciou), a transcrição lê todos os pedaços e ouve tudo, como numa gravação antiga.

Sem o modelo baixado, a transcrição falha com o aviso de onde baixar, e a gravação fica guardada para transcrever depois.

## Recuperar uma gravação

Todo ditado fica guardado em `<pasta privada>/recordings/<id>/`:

```
recordings/rec-<sufixo>/
  recording.json      quando começou, quantos segundos, o estado, o texto e o erro (version: 1)
  chunks/000000.pcm   os pedaços do áudio, na ordem
```

Os estados são `recording`, `interrupted`, `transcribing`, `transcribed` e `failed`. Ao subir, o servidor marca como interrompidas as que estavam gravando ou transcrevendo quando ele parou. Um ditado cancelado também fica interrompido. O que se ouviu durante a gravação fica só na memória: um app que cai no meio de um ditado deixa a gravação interrompida, com o áudio todo no disco, e transcrevê-la de novo ouve tudo, do primeiro pedaço ao último. Transcrever de novo uma gravação (falhou, interrompida ou já transcrita) sempre ouve tudo.

Em **Configurações → Transcrição**, a lista mostra cada gravação (a mais nova primeiro) com a data, a duração, o estado e o texto. Dá para ouvir, transcrever de novo, copiar o texto e apagar. É assim que se acha um ditado que se perdeu: o app caiu no meio, a transcrição falhou, o ditado foi cancelado ou o texto não foi enviado.

## Contrato

`transcription` (`src/shared/contracts/transcription.contract.ts`): `model`, `download`, `start`, `append`, `transcribe`, `list`, `audio`, `remove` e `cancel`. O evento `transcription:changed` avisa que uma gravação ou o modelo mudou, e as telas releem; `transcription:heard` leva o id da gravação no ar e todo o texto ouvido dela até ali (provisório: o final sai de `transcribe`).

`cancel` recebe o id e devolve a gravação já interrompida. Uma que já estava interrompida (cancelada duas vezes, ou interrompida pela gravação seguinte) volta como está; uma sendo transcrita falha com `busy`, e uma transcrita ou que falhou, com `not-recording`. Um pedaço que chega depois ainda é guardado, sem ser ouvido.

`cancel` e `heard` entraram sem subir o `PROTOCOL`. App novo com servidor de antes deles: sem `heard`, a caixa trava sem texto provisório e o final entra ao parar; `cancel` responde `unknown-channel`, e a interface não mostra erro (a caixa já foi desfeita, e a gravação fica gravando até o próximo `start` ou o servidor subir de novo, que a marcam interrompida). App de antes com servidor novo: o evento que ele não conhece é descartado, e ele nunca chama `cancel`.
