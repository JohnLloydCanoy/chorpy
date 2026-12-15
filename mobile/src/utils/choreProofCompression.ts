import * as ImageManipulator from 'expo-image-manipulator';

const MAX_WIDTH = 1080;
const MAX_HEIGHT = 1920;
const MAX_PROOF_BYTES = Math.floor(1.2 * 1024 * 1024);
const QUALITY_STEPS = [0.72, 0.52, 0.38] as const;

export interface CompressedChoreProof {
  uri: string;
  base64: string;
  mimeType: 'image/jpeg';
}

function estimateBase64Bytes(b64: string): number {
  return Math.floor((b64.length * 3) / 4);
}

function computeResizeActions(width?: number, height?: number): ImageManipulator.Action[] {
  if (width && height && width > 0 && height > 0) {
    const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
    if (scale >= 1) return [];
    return [
      {
        resize: {
          width: Math.max(1, Math.round(width * scale)),
          height: Math.max(1, Math.round(height * scale)),
        },
      },
    ];
  }
  return [{ resize: { width: MAX_WIDTH } }];
}

export async function compressChoreProofPhoto(
  uri: string,
  width?: number,
  height?: number
): Promise<CompressedChoreProof> {
  const actions = computeResizeActions(width, height);
  let lastResult: CompressedChoreProof | null = null;

  for (const compress of QUALITY_STEPS) {
    const result = await ImageManipulator.manipulateAsync(uri, actions, {
      compress,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    });
    if (result.base64) {
      lastResult = {
        uri: result.uri,
        base64: result.base64,
        mimeType: 'image/jpeg',
      };
      if (estimateBase64Bytes(result.base64) <= MAX_PROOF_BYTES) {
        return lastResult;
      }
    }
  }

  if (lastResult) return lastResult;
  throw new Error('Could not compress captured photo.');
}
