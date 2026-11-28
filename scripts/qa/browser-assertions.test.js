import { describe, expect, it } from 'vitest';
import { classifyConsoleErrors } from './browser-assertions.js';

describe('browser QA expected resource errors', () => {
  it('allows only a resource error whose location URL is explicitly expected', () => {
    const expectedUrl = 'http://127.0.0.1:4175/projects/packlog/qa-cover.svg';
    const errors = [
      { text: 'Failed to load resource: net::ERR_FAILED', url: expectedUrl },
      { text: 'Failed to load resource: net::ERR_FAILED', url: 'http://127.0.0.1:4175/unexpected.js' },
      { text: 'Uncaught TypeError: fixture failure', url: expectedUrl },
    ];

    const result = classifyConsoleErrors(errors, new Set([expectedUrl]));

    expect(result.expected).toEqual([errors[0]]);
    expect(result.unexpected).toEqual([errors[1], errors[2]]);
  });
});
