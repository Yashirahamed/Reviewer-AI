const github = require('@actions/github');

/**
 * Fetches the changed C# files from a Pull Request.
 * @param {string} token - The GitHub Token
 * @param {number} prNumber - The PR Number
 * @returns {Promise<Array>} - Array of objects containing filename and patch
 */
async function getCSharpFiles(token, prNumber) {
  const octokit = github.getOctokit(token);
  const context = github.context;
  
  const { owner, repo } = context.repo;

  // Fetch the list of files changed in the PR
  const { data: files } = await octokit.rest.pulls.listFiles({
    owner,
    repo,
    pull_number: prNumber,
    per_page: 100 // Handles up to 100 files for the prototype
  });

  // Filter for added or modified C# files, ignore deleted ones
  const csFiles = files.filter(file => 
    file.filename.endsWith('.cs') &&
    (file.status === 'added' || file.status === 'modified') &&
    file.patch // Ensure patch exists
  );

  return csFiles.map(file => ({
    filename: file.filename,
    patch: file.patch // The unified diff of the changes
  }));
}

/**
 * Gets the latest commit SHA for the PR, needed to attach comments.
 */
async function getLatestCommitId(token, prNumber) {
  const octokit = github.getOctokit(token);
  const { owner, repo } = github.context.repo;
  
  const { data: commits } = await octokit.rest.pulls.listCommits({
    owner,
    repo,
    pull_number: prNumber
  });
  
  if (commits.length === 0) throw new Error("No commits found in PR");
  return commits[commits.length - 1].sha;
}

/**
 * Posts review comments directly onto specific lines of the PR.
 * @param {string} token - GitHub Token
 * @param {number} prNumber - PR Number
 * @param {Array} comments - Array of comment objects: { path, line, body }
 * @param {string} commitId - The commit ID to attach the comment to
 */
async function postReviewComments(token, prNumber, comments, commitId) {
  const octokit = github.getOctokit(token);
  const { owner, repo } = github.context.repo;

  if (comments && comments.length > 0) {
    // 1. Create a PR review containing our inline comments
    await octokit.rest.pulls.createReview({
      owner,
      repo,
      pull_number: prNumber,
      commit_id: commitId,
      event: 'COMMENT',
      comments: comments.map(c => ({
        path: c.path,
        line: c.line,
        body: c.body
      }))
    });

    // 2. Post a summary comment so it explicitly shows up on the main Conversation page
    const summaryBody = `### 🤖 AI Code Review Summary\n\nI found **${comments.length}** issues in this Pull Request:\n\n` + 
      comments.map(c => `- **${c.path} (Line ${c.line})**: ${c.body.split('\\n')[0]}`).join('\\n') +
      `\n\n*Please check the **Files changed** tab to see my detailed code fixes!*`;

    await octokit.rest.issues.createComment({
      owner,
      repo,
      issue_number: prNumber,
      body: summaryBody
    });
  } else {
    // Post a success comment indicating no issues were found!
    await octokit.rest.issues.createComment({
      owner,
      repo,
      issue_number: prNumber,
      body: `### 🤖 AI Code Review Summary\n\nI analyzed the C# changes and found **0** critical issues. Great job! 👍`
    });
  }
}

module.exports = {
  getCSharpFiles,
  postReviewComments,
  getLatestCommitId
};
