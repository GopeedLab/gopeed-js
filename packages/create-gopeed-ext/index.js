#!/usr/bin/env node
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import prompts from 'prompts';
import validateName from 'validate-npm-package-name';

const usage = 'Usage: create-gopeed-ext [name] [--name name] [--template vanilla|rspack]';
async function create() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      template: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  if (positionals.length > 1 || (values.name && positionals.length)) throw new Error(usage);
  let name = values.name ?? positionals[0];
  let template = values.template;
  function projectName(input) {
    if (!input?.trim()) throw new Error('Enter an extension name');
    const normalized = input.startsWith('gopeed-extension-') ? input : 'gopeed-extension-' + input;
    if (normalized === 'gopeed-extension-' || !validateName(normalized).validForNewPackages)
      throw new Error('Invalid extension name: ' + input);
    return normalized;
  }
  if (name !== undefined) name = projectName(name);
  if (template !== undefined && !['vanilla', 'rspack'].includes(template)) throw new Error(usage);
  if (!name || !template) {
    if (!process.stdin.isTTY || !process.stdout.isTTY)
      throw new Error(usage + '\nExample: create-gopeed-ext album --template rspack');
    const questions = [];
    if (!name)
      questions.push({
        type: 'text',
        name: 'name',
        message: 'Extension name',
        validate(input) {
          try {
            projectName(input);
            return true;
          } catch (error) {
            return error.message;
          }
        },
      });
    if (!template)
      questions.push({
        type: 'select',
        name: 'template',
        message: 'Template',
        choices: [
          { title: 'Vanilla JS', value: 'vanilla' },
          { title: 'Rspack + Biome', value: 'rspack' },
        ],
      });
    const answers = await prompts(questions, {
      onCancel() {
        throw new Error('Cancelled');
      },
    });
    name = name ?? projectName(answers.name);
    template = template ?? answers.template;
  }
  const dest = resolve(name);
  const root = fileURLToPath(new URL('./templates/', import.meta.url));
  await mkdir(dest);
  try {
    await cp(join(root, 'shared'), dest, { recursive: true });
    await cp(join(root, template), dest, { recursive: true });
    if (template === 'rspack') await rename(join(dest, 'biome.template.json'), join(dest, 'biome.json'));
    await rename(join(dest, 'gitignore'), join(dest, '.gitignore'));
    const entry = template === 'rspack' ? 'dist/index.js' : 'index.js';
    const manifest = {
      name,
      title: name,
      version: '1.0.0',
      scripts: [{ event: 'onResolve', match: { urls: ['https://example.com/blob'] }, entry }],
    };
    await writeFile(join(dest, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    const packagePath = join(dest, 'package.json');
    const pkg = JSON.parse(await readFile(packagePath, 'utf8'));
    pkg.name = name;
    await writeFile(packagePath, JSON.stringify(pkg, null, 2) + '\n');
  } catch (error) {
    await rm(dest, { recursive: true, force: true });
    throw error;
  }
  console.log(`Created ${dest}\n  cd ${name}\n  pnpm install\n  pnpm test`);
}
create().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
