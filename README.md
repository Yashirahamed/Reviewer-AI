# AI PR Reviewer for C#

An intelligent GitHub Action that automatically reviews C# Pull Requests using LLMs. It focuses specifically on null-handling correctness, asynchronous programming patterns, and SOLID clean code principles.

## Features

- **C# Native Focus**: Extracts only `.cs` file patches, saving context limits.
- **Strict Guidelines**: Reviews specifically for NullReferenceExceptions, blocking async calls (`.Result`, `.Wait()`), and code smells.
- **Inline Comments**: Posts formatted suggestions and code fixes directly onto the changed lines in the Pull Request.
- **Agent Output Validation**: Built-in retry loops ensure the LLM returns strictly parsable JSON.

## Usage

Create a workflow file in your `.github/workflows/` directory (e.g., `ai-review.yml`):

```yaml
name: "AI Code Review"
on:
  pull_request:
    types: [opened, synchronize]

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4
      
      - name: Run AI PR Reviewer
        uses: your-username/ai-pr-reviewer@main
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          model_api_key: ${{ secrets.MODEL_API_KEY }}
```

## Inputs

| Input | Description | Required |
|-------|-------------|----------|
| `github_token` | The GitHub Token to interact with the API. Usually `${{ secrets.GITHUB_TOKEN }}`. | Yes |
| `model_api_key` | The API Key for the LLM (e.g., Gemini API Key). Store this in your repository secrets. | Yes |
| `pr_number` | Optional override for the PR number. If omitted, the action auto-detects it from the payload. | No |

## Development

1. Install dependencies: `npm install`
2. Compile the action: `npm run build`
3. Ensure the `/dist` directory is committed.
