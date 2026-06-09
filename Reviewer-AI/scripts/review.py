import os
import json
import requests
import unidiff
import google.generativeai as genai

# Configuration
GITHUB_TOKEN = os.environ.get("GITHUB_TOKEN")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
GITHUB_REPOSITORY = os.environ.get("GITHUB_REPOSITORY")
PR_NUMBER = os.environ.get("PR_NUMBER")
COMMIT_SHA = os.environ.get("COMMIT_SHA")

if not all([GITHUB_TOKEN, GEMINI_API_KEY, GITHUB_REPOSITORY, PR_NUMBER, COMMIT_SHA]):
    print("Missing required environment variables.")
    exit(1)

# Configure Gemini
genai.configure(api_key=GEMINI_API_KEY)
model = genai.GenerativeModel(
    'gemini-1.5-flash',
    generation_config={"response_mime_type": "application/json"}
)

def get_pr_diff():
    """Fetches the PR diff from the GitHub API."""
    url = f"https://api.github.com/repos/{GITHUB_REPOSITORY}/pulls/{PR_NUMBER}"
    headers = {
        "Authorization": f"Bearer {GITHUB_TOKEN}",
        "Accept": "application/vnd.github.v3.diff"
    }
    response = requests.get(url, headers=headers)
    response.raise_for_status()
    return response.text

def post_review(comments):
    """Posts inline comments as a PR review using the GitHub API."""
    if not comments:
        print("No code review issues found. No review comments to post.")
        return

    url = f"https://api.github.com/repos/{GITHUB_REPOSITORY}/pulls/{PR_NUMBER}/reviews"
    headers = {
        "Authorization": f"Bearer {GITHUB_TOKEN}",
        "Accept": "application/vnd.github.v3+json"
    }
    
    payload = {
        "commit_id": COMMIT_SHA,
        "event": "COMMENT",
        "comments": comments
    }
    
    response = requests.post(url, headers=headers, json=payload)
    if response.status_code not in [200, 201]:
        print(f"Error posting review: {response.status_code} - {response.text}")
    else:
        print(f"Successfully posted {len(comments)} review comments.")

def analyze_hunk(file_path, hunk_str, added_lines):
    """Sends a code chunk to Gemini and requests code review feedback in JSON format."""
    prompt = f"""You are an expert Senior C# Engineer performing a code review.
Focus your review strictly on:
- Unhandled null exceptions and proper null-handling patterns
- Breaking async patterns and async/await correctness (e.g., async void, missing awaits)
- Violations of clean code design principles and SOLID principles
- Logic failures and potential runtime errors

You are reviewing a specific chunk of changed code in the file `{file_path}`.
The code chunk is provided below, with line numbers at the start of each line.
The lines starting with a '+' are the ones newly added or modified in this PR.
Only provide review comments for these added/modified lines if you find an issue.
Do NOT comment on code that is perfectly fine. Do NOT provide praise.

If there are no issues, return an empty JSON array `[]`.

Return your feedback strictly as a JSON array of objects. Each object MUST have:
- "line": The integer line number where the issue occurs (must match a line number from the chunk).
- "body": Your detailed, actionable review comment.

Code chunk to review:
{hunk_str}
"""
    try:
        response = model.generate_content(prompt)
        result = json.loads(response.text)
        
        filtered_comments = []
        for item in result:
            line_no = item.get("line")
            # Only post comments on lines that were actually added/modified in this PR hunk
            if line_no in added_lines:
                filtered_comments.append({
                    "path": file_path,
                    "line": line_no,
                    "side": "RIGHT",
                    "body": item.get("body")
                })
        return filtered_comments
    except Exception as e:
        print(f"Error analyzing hunk in {file_path}: {e}")
        return []

def main():
    try:
        print(f"Fetching diff for PR #{PR_NUMBER} in {GITHUB_REPOSITORY}...")
        diff_text = get_pr_diff()
        patch_set = unidiff.PatchSet(diff_text)
    except Exception as e:
        print(f"Error fetching or parsing diff: {e}")
        return

    all_comments = []

    for patched_file in patch_set:
        # We only care about C# files, skip deleted files
        if not patched_file.path.endswith('.cs') or patched_file.is_removed_file:
            continue
            
        file_path = patched_file.path
        print(f"Analyzing {file_path}...")
        
        for hunk in patched_file:
            hunk_str = ""
            added_lines = set()
            
            for line in hunk:
                # Include context lines and added lines to give the LLM full picture
                if line.is_added or line.is_context:
                    line_no = line.target_line_no
                    if line_no is not None:
                        prefix = "+" if line.is_added else " "
                        hunk_str += f"{line_no} | {prefix} {line.value}"
                        if line.is_added:
                            added_lines.add(line_no)
                            
            if not added_lines:
                continue # No added/modified lines in this hunk, skip
                
            comments = analyze_hunk(file_path, hunk_str, added_lines)
            all_comments.extend(comments)

    post_review(all_comments)

if __name__ == "__main__":
    main()
