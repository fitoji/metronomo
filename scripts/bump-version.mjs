#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);

function getFlagValue(flag) {
  const index = args.indexOf(flag);
  if (index !== -1 && index + 1 < args.length) {
    return args[index + 1];
  }
  const prefix = `${flag}=`;
  const match = args.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : null;
}

const hasFlag = (flag) => args.includes(flag);

const explicitType = getFlagValue('--type');
const explicitMessage = getFlagValue('--message');
const dryRun = hasFlag('--dry-run');
const shouldCommit = hasFlag('--commit');
const shouldTag = hasFlag('--tag');

function getLastCommitMessage() {
  try {
    return execSync('git log -1 --pretty=%B', { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function detectBumpKind({ type, message }) {
  if (type) {
    const normalized = type.toLowerCase();
    if (normalized === 'major' || normalized === 'breaking') return 'major';
    if (normalized === 'minor' || normalized === 'feat' || normalized === 'feature') return 'minor';
    if (normalized === 'patch' || normalized === 'fix') return 'patch';
    throw new Error(`Unsupported --type "${type}". Use feat|fix|major|minor|patch.`);
  }

  const text = message || getLastCommitMessage();
  if (!text) return null;

  const firstLine = text.split('\n')[0].trim();
  if (/^[a-z]+(\([^)]+\))?!:/i.test(firstLine) || /^BREAKING CHANGE:/m.test(text)) {
    return 'major';
  }
  if (/^feat(\([^)]+\))?:/i.test(firstLine)) {
    return 'minor';
  }
  if (/^fix(\([^)]+\))?:/i.test(firstLine)) {
    return 'patch';
  }
  return null;
}

function bumpSemver(version, kind) {
  const match = version.trim().match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) {
    throw new Error(`Invalid semver "${version}" in package.json`);
  }
  let major = Number(match[1]);
  let minor = Number(match[2]);
  let patch = Number(match[3]);

  if (kind === 'major') {
    major += 1;
    minor = 0;
    patch = 0;
  } else if (kind === 'minor') {
    minor += 1;
    patch = 0;
  } else if (kind === 'patch') {
    patch += 1;
  }

  return `${major}.${minor}.${patch}`;
}

const kind = detectBumpKind({ type: explicitType, message: explicitMessage });
if (!kind) {
  console.log('No feat/fix/breaking change detected; skipping version bump.');
  process.exit(0);
}

const pkgPath = resolve(process.cwd(), 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const currentVersion = pkg.version;
const nextVersion = bumpSemver(currentVersion, kind);

console.log(`${dryRun ? '[dry-run] ' : ''}Bump (${kind}): ${currentVersion} -> ${nextVersion}`);

if (dryRun) {
  process.exit(0);
}

pkg.version = nextVersion;
writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

if (shouldCommit) {
  execSync('git add package.json', { stdio: 'inherit' });
  execSync(`git commit -m "chore(release): v${nextVersion}"`, { stdio: 'inherit' });
  if (shouldTag) {
    execSync(`git tag -a "v${nextVersion}" -m "v${nextVersion}"`, { stdio: 'inherit' });
  }
}
