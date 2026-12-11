# SkillPilotAI

**Learn Anything. Understand Everything. Create Anything.**

SkillPilotAI is a universal AI learning and video creation platform powered by **Zara AI**. It adapts to any subject—science, mathematics, anatomy, history, databases, programming, or creative storytelling—without forcing programming examples into unrelated topics.

## Architecture

- `shared/` (`@skillpilot/shared`): Shared TypeScript contracts across frontend, backend, and renderer.
- `frontend/` (`@skillpilot/frontend`): React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide Icons.
- `backend/` (`@skillpilot/backend`): Express, TypeScript, Zod validation, Helmet, CORS, rate limiting, AES-256-GCM per-user API key encryption, SSE streaming, and background video job manager.
- `video-renderer/` (`@skillpilot/video-renderer`): Remotion compositions (`SubjectExplainerVideo`) for subject-aware MP4 rendering.
- `database/migrations/`: Versioned Supabase PostgreSQL schema, Row Level Security (RLS), and private storage bucket policies.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` (and configure `backend/.env` / `frontend/.env` as needed):
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL`
   - `ENCRYPTION_SECRET` (at least 16+ characters)
   - `GEMINI_API_KEY` (or users can add their own encrypted key in Settings)
   - Optional: `TAVILY_API_KEY`, `VEO_MODEL`, `ELEVENLABS_API_KEY`
3. Apply `database/migrations/001_initial_schema.sql` in your Supabase SQL Editor.
4. Build all workspaces:
   ```bash
   npm run build
   ```
5. Start development servers:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```

## Testing

```bash
npm run test:backend
npm run test:frontend
```

## Deployment (GitHub + Supabase + Render)

1. Push this repository to GitHub.
2. Create a fresh Supabase project and run `database/migrations/001_initial_schema.sql`.
3. Use `render.yaml` in Render (Blueprint) or create the two services (`skillpilot-backend` and `skillpilot-frontend`) manually.
4. Set all environment variables in Render (`FRONTEND_URL`, `VITE_API_BASE_URL`, Supabase keys, `ENCRYPTION_SECRET`, `GEMINI_API_KEY`).
5. **Hosting Note on Video Rendering:** Remotion MP4 rendering uses headless Chromium + FFmpeg and requires sufficient CPU and memory. Render's free tier may sleep or hit memory/time limits during video renders; use a paid worker/instance or an external rendering worker for heavy production video loads.
