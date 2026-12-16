// Used only by the hosted deployment gate; never executes artifact contents.
module.exports = async function verifyPrCi({
  github,
  context,
  workflow,
  artifactPrefix = 'frontend-build',
  requiredJobs,
}) {
  const fail = (message) => {
    throw new Error(`${message}. Check the release source and tested develop revision.`)
  }
  const production = context.ref === 'refs/heads/main'
  const target = production ? 'main' : 'develop'
  if (context.eventName !== 'push' || context.ref !== 'refs/heads/' + target)
    fail('Only develop and main pushes may deploy')
  const repo = context.repo
  const fullName = `${repo.owner}/${repo.repo}`
  const { data: tip } = await github.rest.git.getRef({ ...repo, ref: 'heads/' + target })
  if (tip.object.sha !== context.sha) fail('This push has been superseded')

  async function mergedPr(sha, base) {
    const prs = await github.paginate(github.rest.repos.listPullRequestsAssociatedWithCommit, {
      ...repo,
      commit_sha: sha,
      per_page: 100,
    })
    const candidates = prs.filter((pr) => pr.merge_commit_sha === sha && pr.base.ref === base)
    if (candidates.length !== 1) fail('No unique merged PR for ' + base)
    const { data: pr } = await github.rest.pulls.get({ ...repo, pull_number: candidates[0].number })
    if (
      !pr.merged ||
      pr.merge_commit_sha !== sha ||
      pr.base.ref !== base ||
      pr.head.repo?.full_name !== fullName
    )
      fail('PR provenance does not match this deployment')
    return pr
  }
  async function treeFor(sha) {
    const { data } = await github.rest.git.getCommit({ ...repo, commit_sha: sha })
    return data.tree.sha
  }
  async function successfulRun(event, sha, gates) {
    const runs = await github.paginate(github.rest.actions.listWorkflowRuns, {
      ...repo,
      workflow_id: workflow,
      event,
      head_sha: sha,
      per_page: 100,
    })
    const run = runs
      .filter(
        (item) =>
          item.event === event &&
          (event !== 'push' || item.head_branch === 'develop') &&
          item.head_sha === sha &&
          item.head_repository?.full_name === fullName &&
          item.path === `.github/workflows/${workflow}`,
      )
      .sort((a, b) => b.id - a.id)[0]
    if (!run || run.status !== 'completed' || run.conclusion !== 'success')
      fail('Latest matching ' + event + ' workflow is not successful')
    const jobs = await github.paginate(github.rest.actions.listJobsForWorkflowRun, {
      ...repo,
      run_id: run.id,
      filter: 'latest',
      per_page: 100,
    })
    for (const name of gates) {
      if (!jobs.some((job) => job.name === name && job.conclusion === 'success'))
        fail(`Missing successful gate: ${name}`)
    }
    return run
  }

  const tree = await treeFor(context.sha)
  let developSha = context.sha
  if (production) {
    const release = await mergedPr(context.sha, 'main')
    if (release.head.ref !== 'develop') fail('Production must come from develop')
    developSha = release.head.sha
    if ((await treeFor(developSha)) !== tree)
      fail('Production differs from the deployed develop tree')
    await successfulRun('push', developSha, ['deploy-develop'])
  }
  const pr = await mergedPr(developSha, 'develop')
  const run = await successfulRun('pull_request', pr.head.sha, requiredJobs)
  const prefix = production ? 'frontend-production' : artifactPrefix
  const artifacts = await github.paginate(github.rest.actions.listWorkflowRunArtifacts, {
    ...repo,
    run_id: run.id,
    per_page: 100,
  })
  const matches = artifacts.filter(
    (item) =>
      item.name === `${prefix}-${tree}` &&
      !item.expired &&
      item.workflow_run?.id === run.id &&
      item.workflow_run?.head_sha === pr.head.sha,
  )
  if (matches.length !== 1) fail('No unexpired PR artifact for the exact merged Git tree')
  return { runId: run.id, artifactId: matches[0].id, tree, prNumber: pr.number }
}
