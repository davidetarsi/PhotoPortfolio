/**
 * What `npm run setup` needs before it runs Terraform. Each problem says how to fix it.
 * @param {{ env: object, exists: (path: string) => boolean, hasCommand: (cmd: string) => boolean }} deps
 * @returns {string[]} Problems; empty when setup can run.
 */
export function setupProblems({ env, exists, hasCommand }) {
  const problems = [];
  if (!hasCommand('terraform')) {
    problems.push(
      'Terraform is not installed: https://developer.hashicorp.com/terraform/install (1.9 or later).',
    );
  }
  if (!env.CLOUDFLARE_API_TOKEN) {
    problems.push(
      'CLOUDFLARE_API_TOKEN is not set: export it in this shell, never in a file (docs/runbook-cloudflare.md, section 2).',
    );
  }
  if (!exists('infra/terraform.tfvars')) {
    problems.push(
      'infra/terraform.tfvars is missing: cp infra/terraform.tfvars.example infra/terraform.tfvars, then fill it in.',
    );
  }
  return problems;
}

/**
 * `terraform output -json` wraps each value in { value, type, sensitive }. Unwraps them and
 * drops sensitive outputs, so a secret never reaches a generated file.
 * @param {Record<string, unknown>} raw - Parsed `terraform output -json`.
 * @returns {Record<string, unknown>} Plain values of the non-sensitive outputs.
 */
export function publicOutputs(raw) {
  return Object.fromEntries(
    Object.entries(raw)
      .filter(([, output]) => !output?.sensitive)
      .map(([name, output]) => [name, output?.value ?? output]),
  );
}

/**
 * The answer to "group the albums into categories?": only a yes turns them on.
 * @param {string} answer
 * @returns {boolean}
 */
export function categoriesAnswer(answer) {
  return ['y', 'yes', 's', 'si', 'sì'].includes(String(answer).trim().toLowerCase());
}

/**
 * `--categories` or `--no-categories` answer the question without asking (scripts, CI).
 * @param {string[]} args
 * @returns {boolean|null} null when neither flag is given.
 */
export function categoriesFlag(args) {
  if (args.includes('--categories')) return true;
  if (args.includes('--no-categories')) return false;
  return null;
}

/**
 * config/admin.config.js with `categories` set to the choice, the rest unchanged. An older
 * config without the key gets it as its last entry.
 * @param {string} source
 * @param {boolean} enabled
 * @returns {string}
 */
export function withCategories(source, enabled) {
  const line = /^(\s*)categories:\s*(true|false)\s*,/m;
  if (line.test(source)) return source.replace(line, `$1categories: ${enabled},`);
  return source.replace(/\n};\s*$/, `\n  categories: ${enabled},\n};\n`);
}
