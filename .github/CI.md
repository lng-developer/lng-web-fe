# Pull request CI

Open work in progress with `gh pr create --draft --base develop`. Draft PRs run `draft-targeted-tests`: ordinary feature or test TypeScript/JavaScript changes use Vitest's changed-file selection. Deletions, shared code, configuration, unknown files, an empty diff, or a failed diff check fall back to both complete test projects. These checks provide early feedback during development.

After pushing the final commit, mark the PR ready for review with `gh pr ready PR_NUMBER`. This runs lint, unit tests, build and bundle checks, plus all six UI shards. Every later ready-PR commit runs the full gate again. The build artifact still belongs to the tested merge tree; `verify-pr-ci` requires all full jobs and the exact tree before deploying develop.

If a CI failure can be retried without a code change, use GitHub Actions **Re-run failed jobs** or `gh run rerun RUN_ID --failed`. To retry a single job, use `gh run rerun --job JOB_ID`. GitHub uses the original event's `GITHUB_SHA` and `GITHUB_REF`, reruns the selected jobs and their downstream dependencies, and reuses outputs from the other jobs. Confirm the run is for the final PR revision before merging. Lint, unit and build are separate jobs so failures can be rerun independently where dependencies allow. [GitHub Docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)
