import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { WeatherService } from '../src/services/WeatherService.js';

describe('F01: CI Security & Secret Hygiene (#6)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('has zero hardcoded Tomorrow.io fallback API keys in .github/workflows/ci.yml', () => {
    const ciPath = path.resolve(process.cwd(), '.github/workflows/ci.yml');
    const ciContent = fs.readFileSync(ciPath, 'utf8');
    expect(ciContent).not.toContain('2HESE6nVPsY0maF3uYCOwT0B3OcAx6lu');
    expect(ciContent).toContain('secrets.VITE_TOMORROW_IO_API_KEY');
    expect(ciContent).toContain('secrets.VITE_GA_MEASUREMENT_ID');
    expect(ciContent).not.toMatch(/VITE_TOMORROW_IO_API_KEY.*\|\|\s*['"][A-Za-z0-9]{15,}['"]/);
  });

  it('documents only optional $0-compatible env vars in .env.example', () => {
    const envPath = path.resolve(process.cwd(), '.env.example');
    const envContent = fs.readFileSync(envPath, 'utf8');
    expect(envContent).toContain('VITE_TOMORROW_IO_API_KEY=');
    expect(envContent).toContain('VITE_GA_MEASUREMENT_ID=');
    expect(envContent).not.toContain('OPENAI_API_KEY');
    expect(envContent).not.toContain('GEMINI_API_KEY');
  });

  it('returns null from WeatherService.getTomorrowApiKey() when secret is unset or placeholder', () => {
    vi.stubEnv('VITE_TOMORROW_IO_API_KEY', '');
    expect(WeatherService.getTomorrowApiKey()).toBeNull();
    vi.stubEnv('VITE_TOMORROW_IO_API_KEY', 'your_tomorrow_io_api_key_here');
    expect(WeatherService.getTomorrowApiKey()).toBeNull();
  });
});
