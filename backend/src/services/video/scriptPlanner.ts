import type { DifficultyLevel, VideoPurpose, VideoScene, VideoScript } from '@skillpilot/shared';
import { heuristicClassifyTopic } from '../ai/topicClassifier.js';
import { generateGeminiJson } from '../ai/gemini.js';

export async function planVideoScript(params: {
  apiKey: string;
  prompt: string;
  purpose: VideoPurpose;
  durationSeconds: number;
  audienceLevel: DifficultyLevel;
  language?: string;
}): Promise<VideoScript> {
  const classification = heuristicClassifyTopic(params.prompt, params.audienceLevel);
  const sceneCount = Math.max(3, Math.min(6, Math.round(params.durationSeconds / 8)));
  const perSceneSec = Math.max(4, Math.round(params.durationSeconds / sceneCount));

  const codeRule = classification.requiresCode
    ? 'For programming/SQL scenes, you may use visualType "code" with a concise codeSnippet.'
    : 'DO NOT use visualType "code" and DO NOT include codeSnippet or Java/programming examples. Use diagram, formula, timeline, comparison, illustration, or cinematic.';

  const script = await generateGeminiJson<VideoScript>({
    apiKey: params.apiKey,
    temperature: 0.4,
    prompt: `Create a ${sceneCount}-scene video script for: "${params.prompt}"
Detected subject domain: ${classification.domain}
Video purpose: ${params.purpose}
Audience level: ${params.audienceLevel}
Target language: ${params.language ?? 'English'}
Target total duration: ~${params.durationSeconds} seconds (~${perSceneSec}s per scene).

${codeRule}

Return valid JSON matching:
{
  "title": string,
  "subject": string,
  "domain": "${classification.domain}",
  "purpose": "${params.purpose}",
  "audienceLevel": "${params.audienceLevel}",
  "totalDurationSeconds": ${params.durationSeconds},
  "scenes": [
    {
      "sceneNumber": 1,
      "title": string,
      "narration": string (1-2 clear spoken sentences),
      "onScreenText": string (short punchy subtitle/headline),
      "visualDirection": string (what should appear visually),
      "visualType": "diagram" | "formula" | "code" | "timeline" | "comparison" | "cinematic" | "illustration",
      "durationSeconds": ${perSceneSec},
      "diagramNodes"?: string[],
      "formula"?: string,
      "codeSnippet"?: string
    }
  ]
}`,
  });

  // Enforce subject-safety guard: strip codeSnippet if non-programming domain
  if (!classification.requiresCode) {
    script.scenes = script.scenes.map((s) => ({
      ...s,
      visualType: s.visualType === 'code' ? 'illustration' : s.visualType,
      codeSnippet: undefined,
    }));
  }

  return script;
}

export async function regenerateSingleScene(params: {
  apiKey: string;
  script: VideoScript;
  sceneNumber: number;
  instruction?: string;
}): Promise<VideoScene> {
  const existing = params.script.scenes.find((s) => s.sceneNumber === params.sceneNumber);
  const scene = await generateGeminiJson<VideoScene>({
    apiKey: params.apiKey,
    temperature: 0.6,
    prompt: `Regenerate scene #${params.sceneNumber} for video "${params.script.title}" (domain: ${params.script.domain}).
Previous scene: ${JSON.stringify(existing ?? {})}
${params.instruction ? `User revision note: ${params.instruction}` : 'Make it clearer and more engaging.'}
${params.script.domain !== 'programming' ? 'Do NOT include programming code.' : ''}

Return valid JSON for one VideoScene object.`,
  });

  return {
    ...scene,
    sceneNumber: params.sceneNumber,
  };
}
