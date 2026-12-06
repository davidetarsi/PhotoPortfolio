import { expect, test } from 'vitest';
import { renderUsernsProfile, USERNS_PROFILE, USERNS_POLICY_FILE, USERNS_BROWSER_ROOT, USERNS_BROWSER_EXE, USERNS_EXE_SHA256 } from './apparmor-policy.js';

test('renders the exact pinned AppArmor exception for headless shell only', () => {
  expect(USERNS_PROFILE).toBe('portfolio-qa-chromium-1243');
  expect(USERNS_POLICY_FILE).toBe('/etc/apparmor.d/portfolio-qa-chromium-1243');
  expect(USERNS_BROWSER_ROOT).toBe('/opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243');
  expect(USERNS_BROWSER_EXE).toBe(`${USERNS_BROWSER_ROOT}/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`);
  expect(USERNS_EXE_SHA256).toBe('ded93a9c9a53a1ae040f08124badcca95c938e9d5015ff340c3b5538c41bf39e');
  expect(renderUsernsProfile()).toBe('abi <abi/4.0>,\ninclude <tunables/global>\n\nprofile portfolio-qa-chromium-1243 /opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell flags=(unconfined) {\n  userns,\n}\n');
});
