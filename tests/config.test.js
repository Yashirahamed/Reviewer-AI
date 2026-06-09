const { getConfig } = require('../src/config');
const core = require('@actions/core');

jest.mock('@actions/core');

describe('config', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return config values from core.getInput', () => {
    core.getInput.mockImplementation((name) => {
      if (name === 'github_token') return 'fake-token';
      if (name === 'model_api_key') return 'fake-key';
      if (name === 'pr_number') return '123';
      return '';
    });

    const config = getConfig();
    expect(config.githubToken).toBe('fake-token');
    expect(config.modelApiKey).toBe('fake-key');
    expect(config.prNumber).toBe('123');
  });
});
