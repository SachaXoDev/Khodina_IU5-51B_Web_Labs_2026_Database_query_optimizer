import {
  AutoProcessor, AutoTokenizer, RawImage, SiglipTextModel, SiglipVisionModel, env,
} from '@huggingface/transformers';
import { l2normalize } from './clip-ranking.js';

export const MODEL_ID = 'Xenova/siglip-base-patch16-224';
export const MODEL_REVISION = '4649052661e53c7000355844105f8a1792088239';
const BATCH_SIZE = 8;
const DIMENSIONS = 768;
const MAX_TOKENS = 64;

export async function loadClip(device, progress_callback) {
  const bundled = device === 'wasm' && import.meta.env?.VITE_BUNDLE_CLIP === '1';
  env.allowLocalModels = bundled;
  env.allowRemoteModels = !bundled;
  if (bundled) env.localModelPath = '/models/';
  const options = { revision: MODEL_REVISION, progress_callback, local_files_only: bundled };
  const modelOptions = { ...options, device, dtype: 'q8' };
  const tokenizer = await AutoTokenizer.from_pretrained(MODEL_ID, options);
  const processor = await AutoProcessor.from_pretrained(MODEL_ID, options);
  const text = await SiglipTextModel.from_pretrained(MODEL_ID, modelOptions);
  let vision;
  try {
    vision = await SiglipVisionModel.from_pretrained(MODEL_ID, modelOptions);
  } catch (error) {
    await text.dispose();
    throw error;
  }

  return {
    async embedText(captions, onBatch) {
      const result = [];
      for (let offset = 0; offset < captions.length; offset += BATCH_SIZE) {
        const batch = captions.slice(offset, offset + BATCH_SIZE);
        const inputs = tokenizer(batch, { padding: 'max_length', truncation: true, max_length: MAX_TOKENS });
        const { pooler_output } = await text(inputs);
        try {
          for (let row = 0; row < batch.length; row++) result.push(pooledRow(pooler_output, row));
        } finally {
          pooler_output.dispose();
        }
        onBatch?.(result.length);
      }
      return result;
    },
    async embedImage(blobOrImage) {
      const image = await RawImage.read(blobOrImage);
      const { pooler_output } = await vision(await processor(image));
      try {
        return pooledRow(pooler_output, 0);
      } finally {
        pooler_output.dispose();
      }
    },
    async dispose() {
      await Promise.all([text.dispose(), vision.dispose()]);
    },
  };
}

function pooledRow(tensor, row) {
  if (tensor.dims.length !== 2 || tensor.dims[1] !== DIMENSIONS || tensor.dims[0] <= row) {
    throw new Error(`Unexpected SigLIP pooled dimensions: ${tensor.dims}.`);
  }
  return l2normalize(tensor.data.subarray(row * DIMENSIONS, (row + 1) * DIMENSIONS));
}