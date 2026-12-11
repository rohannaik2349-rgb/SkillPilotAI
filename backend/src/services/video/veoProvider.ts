import fs from 'node:fs/promises';
import path from 'node:path';
import type { VideoAspectRatio } from '@skillpilot/shared';
import { env } from '../../config/env.js';

export async function generateVeoVideo(params: {
  apiKey: string;
  prompt: string;
  aspectRatio: VideoAspectRatio;
  outputPath: string;
  imageBase64?: string;
  imageMimeType?: string;
  cancelSignal?: AbortSignal;
}): Promise<string> {
  const model = env.VEO_MODEL || 'veo-2.0-generate-001';
  const startUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:predictLongRunning?key=${encodeURIComponent(params.apiKey)}`;

  const instance: Record<string, unknown> = { prompt: params.prompt };
  if (params.imageBase64 && params.imageMimeType) {
    instance.image = {
      bytesBase64Encoded: params.imageBase64,
      mimeType: params.imageMimeType,
    };
  }

  const startRes = await fetch(startUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      instances: [instance],
      parameters: {
        aspectRatio: params.aspectRatio,
      },
    }),
    signal: params.cancelSignal,
  });

  if (!startRes.ok) {
    const errText = await startRes.text();
    throw new Error(
      `Native Veo generation unavailable (HTTP ${startRes.status}): ${errText.slice(0, 220)}. Use Remotion Explainer as a real alternative.`,
    );
  }

  const op = (await startRes.json()) as { name?: string };
  if (!op.name) {
    throw new Error('Veo did not return a long-running operation ID.');
  }

  // Poll operation
  const opUrl = `https://generativelanguage.googleapis.com/v1beta/${op.name}?key=${encodeURIComponent(params.apiKey)}`;
  for (let i = 0; i < 45; i++) {
    if (params.cancelSignal?.aborted) {
      throw new Error('Video generation cancelled by user.');
    }

    await new Promise((r) => setTimeout(r, 4000));
    const pollRes = await fetch(opUrl, { signal: params.cancelSignal });
    if (!pollRes.ok) continue;

    const pollJson = (await pollRes.json()) as {
      done?: boolean;
      error?: { message?: string };
      response?: {
        generateVideoResponse?: {
          generatedSamples?: Array<{ video?: { uri?: string } }>;
        };
      };
    };

    if (pollJson.error) {
      throw new Error(pollJson.error.message ?? 'Veo operation failed.');
    }

    if (pollJson.done) {
      const videoUri =
        pollJson.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
      if (!videoUri) {
        throw new Error('Veo completed without returning a downloadable video URI.');
      }

      const downloadUrl = `${videoUri}${videoUri.includes('?') ? '&' : '?'}key=${encodeURIComponent(params.apiKey)}`;
      const fileRes = await fetch(downloadUrl, { signal: params.cancelSignal });
      if (!fileRes.ok) {
        throw new Error(`Failed to download Veo MP4 (HTTP ${fileRes.status}).`);
      }

      const buf = Buffer.from(await fileRes.arrayBuffer());
      await fs.mkdir(path.dirname(params.outputPath), { recursive: true });
      await fs.writeFile(params.outputPath, buf);
      return params.outputPath;
    }
  }

  throw new Error('Veo generation timed out while waiting for completion.');
}
