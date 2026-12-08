import { describe, expect, test } from 'vitest';
import { fail } from '../../../../../shared/kernel/result';
import { SherpaOnnxAdapter } from './sherpa-onnx.adapter';

describe('SherpaOnnxAdapter', () => {
  test('[SHERPA-BUS-U01] says which file of the model is missing, without loading anything', async () => {
    const files = {
      encoder: '/sem/modelo/encoder.int8.onnx',
      decoder: '/sem/modelo/decoder.int8.onnx',
      joiner: '/sem/modelo/joiner.int8.onnx',
      tokens: '/sem/modelo/tokens.txt',
    };
    expect(await new SherpaOnnxAdapter(1).transcribe(files, [], 16_000)).toStrictEqual(
      fail({
        code: 'model-missing',
        message: 'Falta um arquivo do modelo: /sem/modelo/encoder.int8.onnx',
      }),
    );
  });
});
