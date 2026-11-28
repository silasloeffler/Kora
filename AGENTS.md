# Kora Workspace Rules

## Post-Build Git Commit & Push

After completing a finished, verified change cycle (tests and build passing, plus Android APK build when native or UI changes require it), always commit and push the clean workspace changes directly to Git without waiting for an extra prompt:

1. Run `node scripts/privacy-check.mjs` first. If it fails or reports any private/personal data (`personal-data/`, `public/personal-seed.local.json`, `Feedback/`, `Kora.apk`, `.env*`), **stop immediately** and do **not** commit or push.
2. Stage changes with `git add -A` and verify via `git status --short` that no sensitive or ignored personal files are staged.
3. Re-verify `node scripts/privacy-check.mjs` on the staged state.
4. Create a concise, descriptive commit (`git commit -m "..."`) and push directly to the tracked remote branch (`git push`).
5. Skip auto-commit/push only if the user explicitly asks not to commit/push, or if the task was read-only (no workspace edits) or failed verification.
