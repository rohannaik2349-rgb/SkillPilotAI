export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';

export type SubjectDomain =
  | 'science'
  | 'mathematics'
  | 'programming'
  | 'history_civics'
  | 'business_economics'
  | 'arts_humanities'
  | 'creative_media'
  | 'career_aptitude'
  | 'general';

export interface TopicClassification {
  subject: string;
  domain: SubjectDomain;
  intent: 'learn' | 'practice' | 'video' | 'research' | 'debug_code' | 'career' | 'general';
  difficulty: DifficultyLevel;
  requiresCode: boolean;
  suggestedVisuals: string[];
}

export interface ApiErrorPayload {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ApiSuccessPayload<T> {
  ok: true;
  data: T;
}

export type ApiResponse<T> = ApiSuccessPayload<T> | ApiErrorPayload;

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
  providers: {
    supabaseConfigured: boolean;
    geminiConfigured: boolean;
    searchConfigured: boolean;
    veoConfigured: boolean;
  };
}

// --- Zara Chat ---
export type MessageRole = 'user' | 'assistant' | 'system';

export interface CitationSource {
  title: string;
  url: string;
  snippet?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  sources?: CitationSource[];
  classification?: TopicClassification;
  createdAt: string;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  subject?: string;
  createdAt: string;
  updatedAt: string;
}

// --- Video Studio ---
export type VideoPurpose =
  | 'educational'
  | 'explainer'
  | 'documentary'
  | 'storytelling'
  | 'cinematic'
  | 'promotional'
  | 'social_media'
  | 'other';

export type VideoAspectRatio = '16:9' | '9:16' | '1:1';

export type VideoEnginePath = 'native_veo' | 'remotion_explainer';

export type VideoJobStatus =
  | 'queued'
  | 'planning'
  | 'processing'
  | 'rendering'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface VideoScene {
  sceneNumber: number;
  title: string;
  narration: string;
  onScreenText: string;
  visualDirection: string;
  visualType: 'diagram' | 'formula' | 'code' | 'timeline' | 'comparison' | 'cinematic' | 'illustration';
  durationSeconds: number;
  codeSnippet?: string;
  formula?: string;
  diagramNodes?: string[];
}

export interface VideoScript {
  title: string;
  subject: string;
  domain: SubjectDomain;
  purpose: VideoPurpose;
  audienceLevel: DifficultyLevel;
  totalDurationSeconds: number;
  scenes: VideoScene[];
}

export interface VideoJob {
  id: string;
  userId: string;
  prompt: string;
  purpose: VideoPurpose;
  aspectRatio: VideoAspectRatio;
  requestedDurationSeconds: number;
  enginePath: VideoEnginePath;
  status: VideoJobStatus;
  stageLabel: string;
  progressPercent?: number;
  script?: VideoScript;
  videoUrl?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

// --- Dynamic Interactive Practice ---
export type QuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'fill_in_blank'
  | 'short_answer'
  | 'long_answer'
  | 'coding'
  | 'numerical'
  | 'scenario';

export interface PracticeQuestion {
  id: string;
  topic: string;
  subject: string;
  difficulty: DifficultyLevel;
  type: QuestionType;
  prompt: string;
  options?: string[];
  starterCode?: string;
  language?: string;
  hint?: string;
}

export interface PracticeEvaluation {
  questionId: string;
  isCorrect: boolean;
  score: number; // 0 to 100
  feedback: string;
  correctExplanation: string;
  weakAreaTag?: string;
}

// --- Provider Settings ---
export type ProviderName = 'gemini' | 'tavily' | 'veo' | 'elevenlabs';

export interface ProviderConnectionStatus {
  provider: ProviderName;
  configured: boolean;
  source: 'user' | 'server_env' | 'none';
  status: 'connected' | 'missing' | 'invalid' | 'quota_exceeded' | 'error';
  lastCheckedAt?: string;
  message?: string;
}
