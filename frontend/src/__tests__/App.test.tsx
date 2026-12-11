import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import App from '../App';

describe('App shell and Dashboard', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: {
          status: 'ok',
          service: 'skillpilot-backend',
          version: '1.0.0',
          timestamp: new Date().toISOString(),
          uptimeSeconds: 10,
          providers: {
            supabaseConfigured: false,
            geminiConfigured: false,
            searchConfigured: false,
            veoConfigured: false,
          },
        },
      }),
    } as Response);
  });

  it('renders SkillPilotAI navigation and live health status', async () => {
    render(<App />);

    expect(screen.getAllByText('SkillPilotAI').length).toBeGreaterThan(0);
    expect(screen.getByText('Welcome to SkillPilotAI')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Backend API')).toBeInTheDocument();
      expect(screen.getByText('Ready')).toBeInTheDocument();
    });
  });
});
