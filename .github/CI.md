# Pull request CI

Open work in progress with `gh pr create --draft --base develop`. Opening, reopening or updating a draft PR skips all automatic jobs. Converting a PR back to draft cancels its in-progress PR workflow. GitHub may still list a skipped run.

Opening a PR as ready, marking a draft ready for review (`gh pr ready PR_NUMBER`), reopening a ready PR or pushing another commit to it triggers the checks for its target branch. PRs into `main` only check that the source branch is `develop`.

Ready PRs into `develop` run dependency audit, lint, unit tests, incremental TypeScript, build and bundle checks, and all six UI shards. The build job no longer waits for lint or unit tests. Local `npm run build` still includes type checking. Audit reports advisories without failing on existing findings. An audit command error still fails the job.

## Caches

The prepare job checks for an exact installed dependency cache before the parallel jobs start. The key includes runner OS and architecture, resolved Node and npm versions, pinned install npm, package metadata, lockfile and the setup action. There is no fallback to a partial dependency key. On a miss, prepare installs once and saves the result. Consumers check the binaries and dependency tree and fall back to a clean install if needed. A push to `develop` primes the base-branch cache for future PRs independently of deployment. Delete a damaged cache in Actions or change the key version to replace it. Compiler metadata uses a separate cache per dependency key and TypeScript configuration, with incremental reuse across revisions in scope.

## Bundle checks and release

The build job runs Vite in development mode with same-origin API URLs and separately in production mode with production settings. Both enforce gzip budgets of 400 KB for the entry, 705 KB for initial JS and 1,500 KB overall. The development build warns on increases above 30 KB against the exact PR base, or first parent for manual runs. The base build shares dependencies when manifests match.

CI uploads `frontend-build-<tree>` and `frontend-production-<tree>` for 14 days. Both deployments use the verified PR run and artifact ID. A main push must come from a merged same-repository develop release PR with a successful develop deployment and an identical Git tree. Deployment stops on missing, stale, failed or mismatched evidence. Never substitute the dev build or rebuild on the production runner. If a package has expired, validate a fresh develop PR before promotion.

If a CI failure can be retried without a code change, use GitHub Actions **Re-run failed jobs** or `gh run rerun RUN_ID --failed`. To retry a single job, use `gh run rerun --job JOB_ID`. GitHub uses the original event's `GITHUB_SHA` and `GITHUB_REF`, reruns the selected jobs and their downstream dependencies, and reuses outputs from the other jobs. Confirm the run is for the final PR revision before merging. Lint, unit and build are separate jobs so failures can be rerun independently where dependencies allow. [GitHub Docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)
