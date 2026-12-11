import React from 'react';
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { SubjectDomain, VideoScene, VideoScript } from '@skillpilot/shared';

export interface ExplainerProps {
  script: VideoScript;
  showSubtitles: boolean;
}

const DOMAIN_ACCENTS: Record<SubjectDomain, { primary: string; secondary: string; badge: string }> = {
  science: { primary: '#10b981', secondary: '#065f46', badge: 'Science' },
  mathematics: { primary: '#3b82f6', secondary: '#1e3a8a', badge: 'Mathematics' },
  programming: { primary: '#8b5cf6', secondary: '#4c1d95', badge: 'Programming' },
  history_civics: { primary: '#f59e0b', secondary: '#78350f', badge: 'History & Civics' },
  business_economics: { primary: '#06b6d4', secondary: '#164e63', badge: 'Business' },
  arts_humanities: { primary: '#ec4899', secondary: '#831843', badge: 'Humanities' },
  creative_media: { primary: '#a855f7', secondary: '#581c87', badge: 'Creative' },
  career_aptitude: { primary: '#6366f1', secondary: '#312e81', badge: 'Career' },
  general: { primary: '#6366f1', secondary: '#312e81', badge: 'Explainer' },
};

const SceneCard: React.FC<{
  scene: VideoScene;
  domain: SubjectDomain;
  showSubtitles: boolean;
  totalScenes: number;
}> = ({ scene, domain, showSubtitles, totalScenes }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const accent = DOMAIN_ACCENTS[domain] ?? DOMAIN_ACCENTS.general;

  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 110 } });
  const opacity = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 20% 20%, ${accent.secondary}55, #070b14 70%)`,
        color: '#f8fafc',
        fontFamily: 'Inter, system-ui, sans-serif',
        padding: 56,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', opacity }}>
        <div
          style={{
            backgroundColor: `${accent.primary}25`,
            border: `1px solid ${accent.primary}`,
            color: accent.primary,
            padding: '6px 16px',
            borderRadius: 999,
            fontSize: 20,
            fontWeight: 700,
          }}
        >
          {accent.badge} • Scene {scene.sceneNumber}/{totalScenes}
        </div>
        <div style={{ fontSize: 18, color: '#94a3b8' }}>SkillPilotAI Studio</div>
      </div>

      {/* Center Content */}
      <div
        style={{
          transform: `translateY(${interpolate(enter, [0, 1], [30, 0])}px)`,
          opacity,
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}
      >
        <h1 style={{ fontSize: 48, fontWeight: 800, margin: 0, lineHeight: 1.15 }}>
          {scene.title}
        </h1>
        <p style={{ fontSize: 28, color: '#cbd5e1', margin: 0, lineHeight: 1.35 }}>
          {scene.onScreenText}
        </p>

        {/* Subject-aware visual block */}
        {scene.visualType === 'diagram' && scene.diagramNodes && scene.diagramNodes.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', marginTop: 8 }}>
            {scene.diagramNodes.map((node, i) => (
              <React.Fragment key={i}>
                <div
                  style={{
                    backgroundColor: '#0f172a',
                    border: `2px solid ${accent.primary}`,
                    borderRadius: 14,
                    padding: '14px 22px',
                    fontSize: 22,
                    fontWeight: 600,
                  }}
                >
                  {node}
                </div>
                {i < scene.diagramNodes!.length - 1 && (
                  <span style={{ fontSize: 28, color: accent.primary }}>→</span>
                )}
              </React.Fragment>
            ))}
          </div>
        )}

        {scene.visualType === 'formula' && scene.formula && (
          <div
            style={{
              backgroundColor: '#0f172a',
              border: `2px solid ${accent.primary}`,
              borderRadius: 16,
              padding: '22px 30px',
              fontSize: 34,
              fontFamily: 'monospace',
              fontWeight: 700,
              color: accent.primary,
            }}
          >
            {scene.formula}
          </div>
        )}

        {scene.visualType === 'code' && scene.codeSnippet && (
          <pre
            style={{
              backgroundColor: '#020617',
              border: '1px solid #334155',
              borderRadius: 16,
              padding: 24,
              fontSize: 20,
              fontFamily: 'monospace',
              color: '#e2e8f0',
              overflow: 'hidden',
              margin: 0,
            }}
          >
            {scene.codeSnippet}
          </pre>
        )}

        {(scene.visualType === 'timeline' ||
          scene.visualType === 'comparison' ||
          scene.visualType === 'illustration' ||
          scene.visualType === 'cinematic') && (
          <div
            style={{
              backgroundColor: '#0f172a99',
              borderLeft: `4px solid ${accent.primary}`,
              borderRadius: 12,
              padding: '18px 24px',
              fontSize: 22,
              color: '#94a3b8',
            }}
          >
            Visual Focus: {scene.visualDirection}
          </div>
        )}
      </div>

      {/* Subtitles / Narration */}
      <div>
        {showSubtitles && (
          <div
            style={{
              backgroundColor: 'rgba(2, 6, 23, 0.85)',
              border: '1px solid #1e293b',
              borderRadius: 14,
              padding: '16px 24px',
              fontSize: 24,
              lineHeight: 1.4,
              color: '#f1f5f9',
            }}
          >
            {scene.narration}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};

export const SubjectExplainerVideo: React.FC<ExplainerProps> = ({ script, showSubtitles }) => {
  const { fps } = useVideoConfig();
  let startFrame = 0;

  return (
    <AbsoluteFill style={{ backgroundColor: '#070b14' }}>
      {script.scenes.map((scene) => {
        const durationInFrames = Math.max(fps * 2, Math.round(scene.durationSeconds * fps));
        const from = startFrame;
        startFrame += durationInFrames;

        return (
          <Sequence key={scene.sceneNumber} from={from} durationInFrames={durationInFrames}>
            <SceneCard
              scene={scene}
              domain={script.domain}
              showSubtitles={showSubtitles}
              totalScenes={script.scenes.length}
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
