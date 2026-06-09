const axios = require('axios');
const core = require('@actions/core');

const SYSTEM_PROMPT = `You are a strict C# AI Code Reviewer. 
Your objective is to review the provided C# code patch and find issues specifically related to:
1. Null-Handling Correctness: Unhandled null exceptions, missing null checks, unsafe dereferencing (NREs).
2. Async Patterns: Blocking calls (e.g., .Result, .Wait()), missing ConfigureAwait(false) in library code, unhandled exceptions in fire-and-forget tasks.
3. SOLID & Clean Code Principles: Violations of Single Responsibility, overly complex methods, tight coupling, and code smells.

You must RETURN ONLY a valid JSON array. Do not include markdown formatting like \`\`\`json or any conversational text.
Format strictly as follows:
[
  {
    "file_name": "filename.cs",
    "line_number": 42,
    "issue_category": "AsyncPattern",
    "description": "Explanation of the issue",
    "suggested_code_fix": "code block of the fix"
  }
]

If no issues are found, return an empty array: []`;

async function callGemini(apiKey, promptText) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
  
  const response = await axios.post(url, {
    contents: [{ parts: [{ text: promptText }] }],
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] }
  }, {
    headers: { 'Content-Type': 'application/json' }
  });

  return response.data.candidates[0].content.parts[0].text;
}

/**
 * Reviews a single file's patch using an Agent Validation Loop to enforce JSON output.
 */
async function reviewFileWithAgentLoop(apiKey, file, customInstructions = '', maxRetries = 2) {
  let userPrompt = `Please review the following patch for file: ${file.filename}\n\nPatch:\n${file.patch}`;
  let attempt = 0;

  let finalSystemPrompt = SYSTEM_PROMPT;
  if (customInstructions && customInstructions.trim() !== '') {
    finalSystemPrompt += `\n\nADDITIONAL TEAM GUIDELINES TO ENFORCE:\n${customInstructions}`;
  }

  while (attempt <= maxRetries) {
    try {
      core.info(`Auditing ${file.filename} (Attempt ${attempt + 1}/${maxRetries + 1})...`);
      
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
      const response = await axios.post(url, {
        contents: [{ parts: [{ text: userPrompt }] }],
        systemInstruction: { parts: [{ text: finalSystemPrompt }] }
      }, {
        headers: { 'Content-Type': 'application/json' }
      });
      
      const responseText = response.data.candidates[0].content.parts[0].text;
      
      // Attempt to clean the response if the LLM hallucinated markdown blocks
      const cleanJsonStr = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
      
      const parsedData = JSON.parse(cleanJsonStr);
      
      if (!Array.isArray(parsedData)) {
        throw new Error("Response is valid JSON but not an array.");
      }

      // Map to GitHub API comment format
      return parsedData.map(issue => ({
        path: file.filename,
        line: issue.line_number, // Must be a line that was changed in the patch
        body: `**[${issue.issue_category}]** ${issue.description}\n\n**Suggested Fix:**\n\`\`\`csharp\n${issue.suggested_code_fix}\n\`\`\``
      }));

    } catch (error) {
      core.warning(`Validation failed on attempt ${attempt + 1}: ${error.message}`);
      
      // Throw immediately on Auth / Bad Request errors to notify the user
      if (error.response && (error.response.status === 400 || error.response.status === 401 || error.response.status === 403)) {
         throw new Error(`LLM API Request Failed (Status ${error.response.status}). Is your MODEL_API_KEY valid? Details: ${error.message}`);
      }
      
      if (attempt === maxRetries) {
        throw new Error(`Agent loop aborted. Failed to get valid JSON for ${file.filename} after ${maxRetries} retries. Last error: ${error.message}`);
      }
      // AGENT LOOP: Feed the error back to the LLM to recursively correct itself
      userPrompt += `\n\nERROR: The previous response failed JSON parsing with error: ${error.message}. You MUST return ONLY valid JSON matching the requested schema. Do not include markdown codeblocks.`;
      attempt++;
    }
  }
  return [];
}

module.exports = {
  reviewFileWithAgentLoop,
  SYSTEM_PROMPT
};
