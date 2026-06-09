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
    
    if (allComments.length > 0) {
      core.info(`Generated ${allComments.length} review comments. Posting to PR...`);
      const commitId = await getLatestCommitId(config.githubToken, prNumber);
      await postReviewComments(config.githubToken, prNumber, allComments, commitId);
      core.info('Successfully posted review comments.');
    } else {
      core.info('AI found no critical issues to report. Great job!');
    }
    
  } catch (error) {
    core.setFailed(error.message);
  }
}

run();
