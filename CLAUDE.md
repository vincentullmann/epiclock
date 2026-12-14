# epiclock

Fourier-epicycle clock. Spec and decisions: `docs/SPEC.md`. Tickets: GitHub issues on this repo.

- `pnpm dev` / `pnpm test` (vitest) / `pnpm build` (tsc + vite). CI deploys `main` to GitHub Pages.
- Keep maths (DFT, path sampling, time->string) pure and unit-tested; rendering and UI stay thin.
- Verify UI changes in a browser (`pnpm dev`) before reporting done.
