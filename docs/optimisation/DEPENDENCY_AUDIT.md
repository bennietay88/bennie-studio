# Dependency audit

> Historical evidence: this document is a dated checkpoint from an earlier source state. It has not been re-audited against current production `main` at `91d445d`; metrics and pass claims here are not current. See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for the verified production baseline and outstanding gates.

## Current working-tree review (2026-12-02)

The current production-source checkout has **41 runtime dependencies and 9 development dependencies**. `@types/compression` was moved from `dependencies` to `devDependencies`: it supplies declarations only, and there are no runtime imports of the package. `npm install --package-lock-only --ignore-scripts --offline` completed, and a direct comparison confirms the lockfile root dependency maps exactly match `package.json`. No package version changed. This classification change has not yet had a fresh production build.

The current TypeScript graph reports no unused dependency candidates, no duplicate dependency declarations, and no unresolved package imports. The graph is not a semantic proof of package need: database/runtime references, config/plugin loading, and npm script use still need manual review. The local shell currently supplies Node `v24.8.0` while `package.json` requires `26.x`; npm reports `EBADENGINE` for local package-management commands. The latest deployed Vercel build passed under its configured Node `26.x`; local verification after this manifest change still needs the matching Node major.


Baseline: 43 direct runtime and 9 development dependencies. After removing the unused Google Generative AI SDK and unreferenced `autoprefixer`: 42 runtime and 8 development dependencies. `npm uninstall` updated both manifest and lockfile; the production build passed after removal.

`npm run audit:architecture:graph` reports candidate packages only. CSS imports for Tailwind, Geist and `tw-animate-css` are now identified. `autoprefixer` had no import, PostCSS config, or npm-script reference, while this project uses Tailwind v4 through `@tailwindcss/vite`; it was removed and the production build passed. The graph still flags `@types/compression`, `@types/cors`, `@types/express`, `@types/node`, and `@types/nodemailer`; these supply ambient declarations for typed libraries and are retained. `tsx` references are found in tests, npm scripts and the development entrypoint, so it is also retained.

`npm ci` succeeded using an external temporary cache under Node v26.13.1. The shell's system Node remains v24.8.0, but project checks can use the task-local Node 26 binary. `npm run audit:prod` passed under Node 26 with 0 production vulnerabilities. `npm audit --audit-level=high` and `npm run audit:prod` both pass with zero reported vulnerabilities. Candidate packages above are intentionally retained based on static usage review.
