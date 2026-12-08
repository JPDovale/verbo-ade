# Transcrição de voz

A pessoa dita no chat em vez de digitar: clica no microfone da caixa de mensagem, fala, clica para parar, e o texto transcrito entra na caixa para ela revisar e enviar. Tudo roda nesta máquina, sem mandar o áudio para lugar nenhum.

## O modelo

O **Parakeet TDT 0.6B v3** da NVIDIA (25 línguas europeias, português entre elas), exportado para ONNX e quantizado em int8 pelo [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). Roda na CPU, pelo addon nativo `sherpa-onnx-node`, no servidor (Node puro), com metade dos núcleos da máquina, até 4.

- **Download:** o modelo não vem com o app (são uns 640 MB). Em Configurações → Transcrição, o botão **Baixar** busca os quatro arquivos de uma revisão fixa do repositório no Hugging Face. Cada um vai para um temporário ao lado do destino e só é renomeado inteiro e com o SHA-256 conferido. O andamento aparece na mesma tela. Um servidor que reinicia no meio do download recomeça só o arquivo que faltava.
- **Onde fica:** `<pasta privada>/models/parakeet-tdt-0.6b-v3-int8/`.
- **Memória:** o modelo é carregado na primeira transcrição e sai da memória depois de 3 minutos sem uso (ele ocupa quase 1 GB).
- **Áudio longo:** o modelo ouve trechos de até 25 s. Cada corte cai no momento mais quieto entre 15 s e 25 s do começo do trecho, para não partir uma palavra no meio.

## A gravação

```
[interface] microfone (16 kHz, mono) ──a cada 2 s──▶ transcription:append ──▶ disco
            parar ──▶ transcription:transcribe ──▶ texto na caixa da mensagem
```

1. `transcription:start` cria a gravação. Uma que ainda estava gravando (o app fechou no meio) fica **interrompida**.
2. O microfone grava PCM de 16 bits, 16 kHz, mono. A cada 2 s, um pedaço vai ao servidor (`transcription:append`), que o grava no disco na hora, um arquivo por pedaço.
3. Ao parar, o último pedaço vai e `transcription:transcribe` transcreve todo o áudio que chegou. O texto entra na caixa da mensagem, depois do que já estava escrito. Nada é enviado sozinho.

Sem o modelo baixado, a transcrição falha com o aviso de onde baixar, e a gravação fica guardada para transcrever depois.

## Recuperar uma gravação

Todo ditado fica guardado em `<pasta privada>/recordings/<id>/`:

```
recordings/rec-<sufixo>/
  recording.json      quando começou, quantos segundos, o estado, o texto e o erro (version: 1)
  chunks/000000.pcm   os pedaços do áudio, na ordem
```

Os estados são `recording`, `interrupted`, `transcribing`, `transcribed` e `failed`. Ao subir, o servidor marca como interrompidas as que estavam gravando ou transcrevendo quando ele parou.

Em **Configurações → Transcrição**, a lista mostra cada gravação (a mais nova primeiro) com a data, a duração, o estado e o texto. Dá para ouvir, transcrever de novo, copiar o texto e apagar. É assim que se acha um ditado que se perdeu: o app caiu no meio, a transcrição falhou ou o texto não foi enviado.

## Contrato

`transcription` (`src/shared/contracts/transcription.contract.ts`): `model`, `download`, `start`, `append`, `transcribe`, `list`, `audio` e `remove`. O evento `transcription:changed` avisa que uma gravação ou o modelo mudou, e as telas releem.
