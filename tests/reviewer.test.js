const { reviewFileWithAgentLoop } = require('../src/reviewer');
const axios = require('axios');
const core = require('@actions/core');

jest.mock('axios');
jest.mock('@actions/core');

describe('reviewer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should parse valid JSON from LLM and map it to PR comments', async () => {
    const fakeResponse = {
      data: {
        candidates: [{
          content: {
            parts: [{
              text: `[
                {
                  "file_name": "test.cs",
                  "line_number": 10,
                  "issue_category": "NullSafety",
                  "description": "Missing null check",
                  "suggested_code_fix": "if (x == null) return;"
                }
              ]`
            }]
          }
        }]
      }
    };

    axios.post.mockResolvedValue(fakeResponse);

    const file = { filename: 'test.cs', patch: 'fake patch data' };
    const comments = await reviewFileWithAgentLoop('fake-key', file);

    expect(comments).toHaveLength(1);
    expect(comments[0].path).toBe('test.cs');
    expect(comments[0].line).toBe(10);
    expect(comments[0].body).toContain('[NullSafety]');
    expect(comments[0].body).toContain('Missing null check');
    expect(comments[0].body).toContain('if (x == null) return;');
  });

  it('should trigger the agent loop and retry on malformed JSON', async () => {
    const fakeMalformedResponse = {
      data: {
        candidates: [{
          content: { parts: [{ text: `Here are my thoughts. Oops no JSON.` }] }
        }]
      }
    };
    
    const fakeValidResponse = {
      data: {
        candidates: [{
          content: { parts: [{ text: `[]` }] }
        }]
      }
    };

    // First call fails parsing, second call succeeds
    axios.post
      .mockResolvedValueOnce(fakeMalformedResponse)
      .mockResolvedValueOnce(fakeValidResponse);

    const file = { filename: 'test.cs', patch: 'fake patch data' };
    const comments = await reviewFileWithAgentLoop('fake-key', file);

    // Should have retried once and returned the empty array from the valid response
    expect(axios.post).toHaveBeenCalledTimes(2);
    expect(comments).toHaveLength(0);
  });
});
