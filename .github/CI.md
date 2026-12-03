# Pull request CI

Draft PRs against `develop` run `draft-targeted-tests`: ordinary feature or test TypeScript/JavaScript changes use Vitest's changed-file selection. Deletions, shared code, configuration, unknown files, an empty diff, or a failed diff check fall back to both complete test projects. These checks are early feedback, not release evidence.

Marking a PR ready for review runs lint, unit tests, build and bundle checks, plus all six UI shards. Every later ready-PR commit runs the full gate again. The build artifact still belongs to the tested merge tree; `verify-pr-ci` requires all full jobs and the exact tree before deploying develop. Never treat a draft run as a release gate.

For a transient failure on an unchanged commit, use GitHub Actions **Re-run failed jobs** or `gh run rerun RUN_ID --failed`; dependent jobs may also rerun. This cannot validate a later commit. Lint, unit and build are separate jobs so failures can be rerun independently where dependencies allow.
