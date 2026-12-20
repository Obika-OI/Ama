# Security Summary

This update strengthens browser storage safety, network request validation, accessibility, reliability, and code maintainability across the application.

- **Browser Storage Validation**: All writes to browser storage now flow through a shared helper (`src/utils/safeStorage.ts`) that enforces an explicit key allowlist, strips control characters, bounds payload size, and validates tokens and dates before saving.
- **Same-Origin Request Validation**: Outgoing API calls routed through `src/utils/apiClient.ts` validate paths against an explicit allowlist of `/api/` routes, reject external origins and path traversal segments, and rebuild query parameters safely. Geocoding requests in `src/utils/googleMaps.ts` construct URLs with `URLSearchParams` and omit credentials.
- **Reliability & Input Handling**: Fixed a conditional check on an asynchronous hydration promise in `server/store.ts`, replaced backtracking filename regular expressions in `src/components/BabyMonitor.tsx` with a linear character sanitizer, removed a loop-counter mutation in `src/utils/qrCodeGenerator.ts`, and associated form labels explicitly with their controls across components.
- **Maintainability & Deduplication**: Removed unused imports and variables across client and server files, extracted large static content arrays into structured JSON data files, and consolidated repeated UI, audio, WebRTC, and storage helper logic.

## PoC Verification

- **Unlisted Storage Key Rejected**: Automated tests confirm `isAllowedStorageKey('untrusted_key')` returns `false`, `setSafeStorageItem('untrusted_key', 'value')` refuses to write, and control characters such as null bytes and newlines are stripped from stored text.
- **Direct Storage Write Confinement**: A repository-wide test verifies that `localStorage.setItem(` appears strictly inside `src/utils/safeStorage.ts` and nowhere else in `src/`.
- **External & Traversal Request URLs Rejected**: Automated tests verify `resolveSafeApiUrl` allows same-origin `/api/` paths while throwing on `https://evil.example/api/health`, `//evil.example/api/health`, `/api/../admin`, and `/other/path`.
- **Linear Filename Sanitization & QR Integrity**: Verified `sanitizeClipFilePrefix` exists for safe linear filename cleanup, `generateQrMatrix` produces valid square matrices without mutating loop counters, and every `<label>` in `src/**/*.tsx` is explicitly paired with a form control.
