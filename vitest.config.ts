import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/ui/**/*.test.tsx', 'tests/ui/**/*.test.ts'],
    setupFiles: ['./tests/ui/setup.ts'],
    globals: false,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage/ui',
      include: [
        'src/utils/seo.ts',
        'src/components/CircularProgress.tsx',
        'src/components/ErrorBoundary.tsx',
        'src/components/LegalConsentModal.tsx',
        'src/components/OfflineQrCode.tsx',
        'src/components/UniversalFooter.tsx',
        'src/components/PRNSafetyCard.tsx',
        'src/components/ActiveAlarmModal.tsx',
        'src/components/AdSenseBanner.tsx',
      ],
    },
  },
});
