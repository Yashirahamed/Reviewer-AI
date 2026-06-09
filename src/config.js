const core = require('@actions/core');

function getConfig() {
  return {
    githubToken: core.getInput('github_token', { required: true }),
    modelApiKey: core.getInput('model_api_key', { required: true }),
    prNumber: core.getInput('pr_number'),
    customInstructions: core.getInput('custom_instructions')
  };
}

module.exports = { getConfig };
