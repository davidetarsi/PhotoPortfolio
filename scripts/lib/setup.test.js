import { describe, expect, it } from 'vitest';
import { categoriesAnswer, categoriesFlag, publicOutputs, setupProblems, withCategories } from './setup.js';

describe('setupProblems', () => {
  const ready = { env: { CLOUDFLARE_API_TOKEN: 't' }, exists: () => true, hasCommand: () => true };

  it('finds nothing when everything is in place', () => {
    expect(setupProblems(ready)).toEqual([]);
  });

  it('names each missing prerequisite with what to do', () => {
    const problems = setupProblems({ env: {}, exists: () => false, hasCommand: () => false });
    expect(problems).toHaveLength(3);
    expect(problems[0]).toMatch(/Terraform is not installed/);
    expect(problems[1]).toMatch(/CLOUDFLARE_API_TOKEN/);
    expect(problems[2]).toMatch(/cp infra\/terraform\.tfvars\.example infra\/terraform\.tfvars/);
  });
});

describe('publicOutputs', () => {
  it('unwraps terraform output -json and drops sensitive values', () => {
    expect(
      publicOutputs({
        project_name: { value: 'mario', type: 'string', sensitive: false },
        turnstile_secret: { value: 'shh', type: 'string', sensitive: true },
      }),
    ).toEqual({ project_name: 'mario' });
  });

  it('accepts plain values too', () => {
    expect(publicOutputs({ project_name: 'mario' })).toEqual({ project_name: 'mario' });
  });
});

describe('categoriesAnswer', () => {
  it('turns categories on only for a yes, in English or Italian', () => {
    for (const yes of ['y', 'Y', 'yes', ' s ', 'si', 'sì']) expect(categoriesAnswer(yes)).toBe(true);
    for (const no of ['', 'n', 'no', 'maybe']) expect(categoriesAnswer(no)).toBe(false);
  });

  it('a flag answers without asking', () => {
    expect(categoriesFlag(['--categories'])).toBe(true);
    expect(categoriesFlag(['--no-categories'])).toBe(false);
    expect(categoriesFlag([])).toBeNull();
  });
});

describe('withCategories', () => {
  const config = `export const adminConfig = {
  backgroundImageUrl: '',
  // comment kept
  categories: false,
};
`;

  it('writes the choice in admin.config.js, keeping the rest', () => {
    const on = withCategories(config, true);
    expect(on).toContain('  categories: true,\n');
    expect(on).toContain('// comment kept');
    expect(withCategories(on, false)).toBe(config);
  });

  it('adds the key to an older config that does not have it', () => {
    const old = "export const adminConfig = {\n  backgroundImageUrl: '',\n};\n";
    expect(withCategories(old, true)).toBe(
      "export const adminConfig = {\n  backgroundImageUrl: '',\n  categories: true,\n};\n",
    );
  });
});
