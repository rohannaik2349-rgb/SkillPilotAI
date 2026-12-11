import type { DifficultyLevel, SubjectDomain, TopicClassification } from '@skillpilot/shared';

const PROGRAMMING_KEYWORDS = [
  'java',
  'python',
  'javascript',
  'typescript',
  'sql',
  'c++',
  'c#',
  'rust',
  'golang',
  'react',
  'html',
  'css',
  'algorithm',
  'data structure',
  'inheritance',
  'polymorphism',
  'recursion',
  'normalization',
  'database',
  'api',
  'git',
  'docker',
  'kubernetes',
  'debug',
  'function',
  'class ',
  'loop',
];

const SCIENCE_KEYWORDS = [
  'photosynthesis',
  'biology',
  'cell',
  'heart',
  'anatomy',
  'physics',
  'newton',
  'gravity',
  'chemistry',
  'atom',
  'molecule',
  'dna',
  'evolution',
  'ecosystem',
  'mitosis',
  'thermodynamics',
  'electricity',
  'magnetism',
  'optics',
];

const MATH_KEYWORDS = [
  'calculus',
  'algebra',
  'geometry',
  'trigonometry',
  'integral',
  'derivative',
  'matrix',
  'probability',
  'statistics',
  'equation',
  'theorem',
  'pythagoras',
];

const HISTORY_KEYWORDS = [
  'history',
  'constitution',
  'civics',
  'revolution',
  'empire',
  'war',
  'independence',
  'treaty',
  'dynasty',
  'parliament',
  'democracy',
];

export function heuristicClassifyTopic(
  prompt: string,
  difficulty: DifficultyLevel = 'beginner',
): TopicClassification {
  const lower = prompt.toLowerCase();

  let domain: SubjectDomain = 'general';
  let requiresCode = false;
  let suggestedVisuals: string[] = ['structured summary', 'real-world analogy'];

  if (PROGRAMMING_KEYWORDS.some((kw) => lower.includes(kw))) {
    domain = 'programming';
    requiresCode = true;
    suggestedVisuals = ['code example', 'execution flow diagram', 'comparison table'];
  } else if (SCIENCE_KEYWORDS.some((kw) => lower.includes(kw))) {
    domain = 'science';
    requiresCode = false;
    suggestedVisuals = ['labeled process diagram', 'step-by-step cycle', 'real-world example'];
  } else if (MATH_KEYWORDS.some((kw) => lower.includes(kw))) {
    domain = 'mathematics';
    requiresCode = false;
    suggestedVisuals = ['formula breakdown', 'worked example', 'geometric/graph intuition'];
  } else if (HISTORY_KEYWORDS.some((kw) => lower.includes(kw))) {
    domain = 'history_civics';
    requiresCode = false;
    suggestedVisuals = ['chronological timeline', 'key milestones table', 'primary context'];
  } else if (lower.includes('space') || lower.includes('cinematic') || lower.includes('story')) {
    domain = 'creative_media';
    requiresCode = false;
    suggestedVisuals = ['cinematic storyboard', 'scene-by-scene narration'];
  } else if (lower.includes('resume') || lower.includes('interview') || lower.includes('career')) {
    domain = 'career_aptitude';
    requiresCode = false;
    suggestedVisuals = ['action checklist', 'sample answer framework'];
  }

  let intent: TopicClassification['intent'] = 'learn';
  if (lower.includes('video') || lower.includes('animation') || lower.includes('cinematic')) {
    intent = 'video';
  } else if (lower.includes('practice') || lower.includes('quiz') || lower.includes('test me')) {
    intent = 'practice';
  } else if (lower.includes('research') || lower.includes('latest') || lower.includes('sources')) {
    intent = 'research';
  } else if (lower.includes('debug') || lower.includes('fix this error')) {
    intent = 'debug_code';
  }

  const subject = prompt.trim().slice(0, 80);

  return {
    subject,
    domain,
    intent,
    difficulty,
    requiresCode,
    suggestedVisuals,
  };
}
