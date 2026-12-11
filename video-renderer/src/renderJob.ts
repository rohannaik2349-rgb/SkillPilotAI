import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
import { bundle } from '@remotion/bundler';
import { makeCancelSignal, renderMedia, selectComposition } from '@remotion/renderer';
import type { VideoAspectRatio, VideoScript } from '@skillpilot/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let cachedServeUrl: string | null = null;

function getDimensions(aspectRatio: VideoAspectRatio): { width: number; height: number } {
  switch (aspectRatio) {
    case '9:16':
      return { width: 720, height: 1280 };
    case '1:1':
      return { width: 720, height: 720 };
    case '16:9':
    default:
      return { width: 1280, height: 720 };
  }
}

export async function renderExplainerVideo(params: {
  script: VideoScript;
  aspectRatio: VideoAspectRatio;
  showSubtitles: boolean;
  outputPath: string;
  onProgress?: (percent: number) => void;
  cancelSignal?: AbortSignal;
}): Promise<string> {
  await fs.mkdir(path.dirname(params.outputPath), { recursive: true });

  if (!cachedServeUrl) {
    // Point to compiled dist/index.js so Remotion's Webpack bundler resolves all .js imports cleanly
    const entryPoint = path.resolve(__dirname, './index.js');
    cachedServeUrl = await bundle({ entryPoint });
  }

  const fps = 30;
  const totalSeconds = params.script.scenes.reduce((sum, s) => sum + Math.max(2, s.durationSeconds), 0);
  const durationInFrames = Math.max(fps * 3, Math.round(totalSeconds * fps));
  const { width, height } = getDimensions(params.aspectRatio);

  const inputProps = {
    script: params.script,
    showSubtitles: params.showSubtitles,
  };

  const composition = await selectComposition({
    serveUrl: cachedServeUrl,
    id: 'SubjectExplainer',
    inputProps,
  });

  const cancelHandle = params.cancelSignal ? makeCancelSignal() : undefined;
  const onAbort = () => cancelHandle?.cancel();
  params.cancelSignal?.addEventListener('abort', onAbort, { once: true });

  try {
    await renderMedia({
      composition: {
        ...composition,
        width,
        height,
        fps,
        durationInFrames,
      },
      serveUrl: cachedServeUrl,
      codec: 'h264',
      outputLocation: params.outputPath,
      inputProps,
      onProgress: ({ progress }) => {
        params.onProgress?.(Math.round(progress * 100));
      },
      cancelSignal: cancelHandle?.cancelSignal,
    });
  } finally {
    params.cancelSignal?.removeEventListener('abort', onAbort);
  }

  return params.outputPath;
}
