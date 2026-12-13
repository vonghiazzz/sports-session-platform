#!/usr/bin/env node

import { spawnSync } from 'node:child_process';

// Vercel Ignored Build Step contract:
// - exit 0: skip the build
// - exit 1: continue the build
// Any missing/ambiguous evidence must fail open and continue the build.

const FRONTEND_BUILD_INPUTS = [
  ':(top)frontend/',
  ':(top)vercel.json',
  ':(top).vercelignore',
  ':(top)package.json',
  ':(top)package-lock.json',
  ':(top)npm-shrinkwrap.json',
  ':(top)pnpm-lock.yaml',
  ':(top)yarn.lock',
  ':(top)bun.lock',
  ':(top)bun.lockb',
  ':(top).npmrc',
  ':(top).nvmrc',
  ':(top).node-version',
  ':(top).gitmodules',
];

const SHA_PATTERN = /^[0-9a-f]{40,64}$/i;

function git(cwd, args) {
  return spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function writeLog(message) {
  process.stderr.write(`[vercel-ignored-build] ${message}\n`);
}

function resolveRepositoryRoot(cwd) {
  const result = git(cwd, ['rev-parse', '--show-toplevel']);
  if (result.error || result.status !== 0) {
    return null;
  }
  return result.stdout.trim() || null;
}

function isCommitAvailable(repositoryRoot, sha) {
  const result = git(repositoryRoot, ['cat-file', '-e', `${sha}^{commit}`]);
  return !result.error && result.status === 0;
}

function ensureCommitAvailable(repositoryRoot, sha, label) {
  if (isCommitAvailable(repositoryRoot, sha)) {
    return true;
  }

  writeLog(`${label} commit is not present locally; fetching exact SHA from origin`);
  const fetchResult = git(repositoryRoot, ['fetch', '--no-tags', '--depth=1', 'origin', sha]);
  if (fetchResult.error || fetchResult.status !== 0) {
    const detail = fetchResult.stderr?.trim() || fetchResult.error?.message || `git fetch exited ${fetchResult.status}`;
    writeLog(`cannot fetch ${label} commit (${detail}); fail open and continue build`);
    return false;
  }

  if (!isCommitAvailable(repositoryRoot, sha)) {
    writeLog(`${label} commit is still unavailable after fetch; fail open and continue build`);
    return false;
  }

  return true;
}

function main(env = process.env, cwd = process.cwd()) {
  const repositoryRoot = resolveRepositoryRoot(cwd);
  if (!repositoryRoot) {
    writeLog('Git repository root unavailable; fail open and continue build');
    return 1;
  }

  const previousSha = (env.VERCEL_GIT_PREVIOUS_SHA || '').trim();
  const currentSha = (env.VERCEL_GIT_COMMIT_SHA || '').trim();

  if (!SHA_PATTERN.test(previousSha)) {
    writeLog('VERCEL_GIT_PREVIOUS_SHA is missing or invalid; first deployment/unknown baseline, continue build');
    return 1;
  }

  if (!SHA_PATTERN.test(currentSha)) {
    writeLog('VERCEL_GIT_COMMIT_SHA is missing or invalid; continue build');
    return 1;
  }

  if (!ensureCommitAvailable(repositoryRoot, previousSha, 'previous successful deployment')) {
    return 1;
  }

  if (!ensureCommitAvailable(repositoryRoot, currentSha, 'current deployment')) {
    return 1;
  }

  const diffResult = git(repositoryRoot, [
    'diff',
    '--quiet',
    previousSha,
    currentSha,
    '--',
    ...FRONTEND_BUILD_INPUTS,
  ]);

  if (diffResult.error || (diffResult.status !== 0 && diffResult.status !== 1)) {
    const detail = diffResult.stderr?.trim() || diffResult.error?.message || `git diff exited ${diffResult.status}`;
    writeLog(`cannot classify frontend changes (${detail}); fail open and continue build`);
    return 1;
  }

  if (diffResult.status === 0) {
    writeLog(`no frontend build-input changes since successful deployment ${previousSha}; skip build`);
    return 0;
  }

  writeLog(`frontend build-input changes detected between ${previousSha} and ${currentSha}; continue build`);
  return 1;
}

process.exitCode = main();
