# Frontend CI and promotion

1. Test release provenance and bundle limits with Node fixtures in `.github/scripts`. Reject stale releases, skipped gates and mixed trees before downloading anything.
2. Share a pinned dependency setup across the jobs in `.github/workflows/quality-gate.yml`. Validate exact cache hits, install on misses and keep the audit visible.
3. Run incremental type checking and the two Vite modes independently of lint and UI tests. Measure the base using the same gzip calculation. Warn above 30 KB growth and enforce 400/705/1500 KB.
4. Promote the matching production package after a verified develop deployment. Preserve activation and rollback. Run local checks and exercise the branch workflow without releasing it.
