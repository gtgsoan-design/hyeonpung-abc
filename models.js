// 오프라인 모델 파일 목록(앱과 작업자가 함께 쓴다). 파일은 모두 'transformers-cache'에 저장한다.
export const STORE = 'transformers-cache';
// 번역: NLLB-200(600M)에서 한국어·네팔어·영어 어휘만 남긴 가벼운 모델. 이 사이트에 16MB씩 나누어 올려 두었다.
export const MT_NAME = 'nllb-kne';
export const MT_BASE = new URL('./models/nllb-kne/', import.meta.url).href;
const parts = (f, n) => Array.from({ length: n }, (_, i) => `${f}.p${String(i).padStart(2, '0')}`);
export const MT_DATA = {
  'encoder_model_quantized.onnx_data': parts('onnx/encoder_model_quantized.onnx_data', 12),
  'decoder_model_merged_quantized.onnx_data': parts('onnx/decoder_model_merged_quantized.onnx_data', 17),
};
export const MT_FILES = ['config.json', 'generation_config.json', 'tokenizer_config.json', 'tokenizer.json',
  'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx', ...Object.values(MT_DATA).flat()];
export const MT_MB = 491;
// 한국어·영어 음성 인식: Whisper base
export const WH_NAME = 'Xenova/whisper-base';
export const WH_BASE = 'https://huggingface.co/Xenova/whisper-base/resolve/main/';
export const WH_FILES = ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer_config.json', 'tokenizer.json',
  'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'];
export const WH_MB = 80;
// 네팔어 음성 인식: AI4Bharat IndicConformer(네팔어 전용, MIT)
export const NE_BASE = new URL('./models/ne-asr/', import.meta.url).href;
export const NE_DATA = { 'nepali_asr.onnx_data': parts('nepali_asr.onnx_data', 7) };
export const NE_FILES = ['vocab.txt', 'model.onnx', ...NE_DATA['nepali_asr.onnx_data']];
export const NE_MB = 138;
// 예전 판에서 받았던 큰 번역 모델(휴대폰 메모리로는 돌릴 수 없어 더 쓰지 않음)
export const OLD_PREFIX = 'https://huggingface.co/Xenova/nllb-200-distilled-600M/';
