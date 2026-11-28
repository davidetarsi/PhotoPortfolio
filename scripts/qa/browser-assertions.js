export function classifyConsoleErrors(errors, expectedResourceUrls) {
  const expected = [];
  const unexpected = [];
  for (const error of errors) {
    if (/^Failed to load resource:/i.test(error.text) && expectedResourceUrls.has(error.url))
      expected.push(error);
    else unexpected.push(error);
  }
  return { expected, unexpected };
}
