# Pull request CI

Open work in progress with `gh pr create --draft --base develop`. Opening, reopening or updating a draft PR skips all automatic jobs. Converting a PR back to draft cancels its in-progress PR workflow. GitHub may still list a skipped run.

Opening a PR as ready, marking a draft ready for review (`gh pr ready PR_NUMBER`), reopening a ready PR or pushing another commit to it triggers the checks for its target branch. PRs into `main` only check that the source branch is `develop`.

Ready PRs into `develop` run lint, unit tests, build and bundle checks, plus all six UI shards. The build artifact still belongs to the tested merge tree; `verify-pr-ci` requires all full jobs and the exact tree before deploying develop.

If a CI failure can be retried without a code change, use GitHub Actions **Re-run failed jobs** or `gh run rerun RUN_ID --failed`. To retry a single job, use `gh run rerun --job JOB_ID`. GitHub uses the original event's `GITHUB_SHA` and `GITHUB_REF`, reruns the selected jobs and their downstream dependencies, and reuses outputs from the other jobs. Confirm the run is for the final PR revision before merging. Lint, unit and build are separate jobs so failures can be rerun independently where dependencies allow. [GitHub Docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)
