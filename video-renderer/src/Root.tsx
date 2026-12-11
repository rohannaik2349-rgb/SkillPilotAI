import React from 'react';
import { Composition } from 'remotion';
import type { VideoScript } from '@skillpilot/shared';
import { SubjectExplainerVideo, type ExplainerProps } from './compositions/SubjectExplainerVideo.js';

const defaultScript: VideoScript = {
  title: 'SkillPilotAI Explainer',
  subject: 'General',
  domain: 'general',
  purpose: 'educational',
  audienceLevel: 'beginner',
  totalDurationSeconds: 15,
  scenes: [
    {
      sceneNumber: 1,
      title: 'Welcome to SkillPilotAI',
      narration: 'Learn anything with subject-aware visual explanations.',
      onScreenText: 'Learn Anything. Understand Everything.',
      visualDirection: 'Clean title card',
      visualType: 'illustration',
      durationSeconds: 5,
    },
  ],
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="SubjectExplainer"
        component={SubjectExplainerVideo as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={450}
        fps={30}
        width={1280}
        height={720}
        defaultProps={{
          script: defaultScript,
          showSubtitles: true,
        } satisfies ExplainerProps}
      />
    </>
  );
};
