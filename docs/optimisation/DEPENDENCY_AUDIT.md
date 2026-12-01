# Dependency audit

Baseline: 43 direct runtime and 9 development dependencies. After removing the unused Google Generative AI SDK and unreferenced `autoprefixer`: 42 runtime and 8 development dependencies. `npm uninstall` updated both manifest and lockfile; the production build passed after removal.

`npm run audit:architecture:graph` reports candidate packages only. CSS imports for Tailwind, Geist and `tw-animate-css` are now identified. `autoprefixer` had no import, PostCSS config, or npm-script reference, while this project uses Tailwind v4 through `@tailwindcss/vite`; it was removed and the production build passed. The graph still flags `@types/compression`, `@types/cors`, `@types/express`, `@types/node`, and `@types/nodemailer`; these supply ambient declarations for typed libraries and are retained. `tsx` references are found in tests, npm scripts and the development entrypoint, so it is also retained.

`npm ci` succeeded using an external temporary cache under Node v26.13.1. The shell's system Node remains v24.8.0, but project checks can use the task-local Node 26 binary. `npm run audit:prod` passed under Node 26 with 0 production vulnerabilities. `npm audit --audit-level=high` and `npm run audit:prod` both pass with zero reported vulnerabilities. Candidate packages above are intentionally retained based on static usage review.
