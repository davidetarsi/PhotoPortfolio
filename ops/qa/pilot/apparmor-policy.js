export const USERNS_PROFILE = 'portfolio-qa-chromium-1243';
export const USERNS_POLICY_FILE = '/etc/apparmor.d/portfolio-qa-chromium-1243';
export const USERNS_BROWSER_ROOT = '/opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243';
export const USERNS_BROWSER_EXE = `${USERNS_BROWSER_ROOT}/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`;
export const USERNS_EXE_SHA256 = 'ded93a9c9a53a1ae040f08124badcca95c938e9d5015ff340c3b5538c41bf39e';
export const USERNS_PLAYWRIGHT_VERSION = '1.63.0';
export const USERNS_CHROMIUM_REVISION = '1243';

export function renderUsernsProfile() {
  return `abi <abi/4.0>,\ninclude <tunables/global>\n\nprofile ${USERNS_PROFILE} ${USERNS_BROWSER_EXE} flags=(unconfined) {\n  userns,\n}\n`;
}
