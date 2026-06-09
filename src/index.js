const core = require('@actions/core');
const githubContext = require('@actions/github');
const { getConfig } = require('./config');
const { getCSharpFiles, getLatestCommitId, postReviewComments } = require('./github');
const { reviewFileWithAgentLoop } = require('./reviewer');

async function run() {
  try {
    core.info('=== Phase 1: Infrastructure and Input Validation ===');
    const config = getConfig();
    
    // Determine the PR number
    let prNumber = config.prNumber;
    if (!prNumber && githubContext.context.payload.pull_request) {
      prNumber = githubContext.context.payload.pull_request.number;
    }
    
    if (!prNumber) {
      throw new Error("Could not determine PR number from inputs or GitHub context.");
    }
    
    core.info(`Starting AI Review for PR #${prNumber}`);
    
    core.info('=== Phase 2: Code Patch Extraction ===');
    const csFiles = await getCSharpFiles(config.githubToken, prNumber);
    
    if (csFiles.length === 0) {
      core.info('No C# files changed in this PR. Exiting successfully.');
      return;
    }
    
    core.info(`Found ${csFiles.length} modified C# file(s) to review.`);
    csFiles.forEach(f => core.debug(`Will review: ${f.filename}`));
    
    core.info('=== Phase 3: AI Auditing & Agent Validation Loop ===');
    let allComments = [];
    
    for (const file of csFiles) {
      const fileComments = await reviewFileWithAgentLoop(config.modelApiKey, file, config.customInstructions);
      allComments = allComments.concat(fileComments);
    }
    
    core.info(`Generated ${allComments.length} review comments. Posting to PR...`);
    const commitId = await getLatestCommitId(config.githubToken, prNumber);
    await postReviewComments(config.githubToken, prNumber, allComments, commitId);
    core.info('Successfully posted review comments.');
    
  } catch (error) {
    core.setFailed(error.message);
    
    // Attempt to post the fatal error directly to the PR Conversation page!
    try {
      const config = getConfig();
      let prNumber = config.prNumber || (githubContext.context.payload.pull_request && githubContext.context.payload.pull_request.number);
      if (prNumber) {
         const octokit = githubContext.getOctokit(config.githubToken);
         await octokit.rest.issues.createComment({
           owner: githubContext.context.repo.owner,
           repo: githubContext.context.repo.repo,
           issue_number: prNumber,
           body: `### 🚨 AI Code Review Error\n\nI encountered a fatal error during the review process:\n\n\`\`\`text\n${error.message}\n\`\`\`\n\n*Check your \`MODEL_API_KEY\` secret or the Action Logs for more details.*`
         });
      }
    } catch (e) {
      core.error("Also failed to post the error comment to the PR: " + e.message);
    }
  }
}

run();
