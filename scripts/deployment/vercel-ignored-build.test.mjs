import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const scriptPath = path.join(testDirectory, 'vercel-ignored-build.mjs');

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
}

function write(cwd, relativePath, content) {
  const absolutePath = path.join(cwd, relativePath);
  mkdirSync(path.dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, content);
}

function createFixture() {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'sports-vercel-ignore-'));
  const repository = path.join(directory, 'repo');
  const remote = path.join(directory, 'origin.git');
  mkdirSync(repository, { recursive: true });

  git(directory, 'init', '--bare', '--initial-branch=main', remote);
  git(repository, 'init', '--initial-branch=main');
  git(repository, 'config', 'user.name', 'Ignored Build Test');
  git(repository, 'config', 'user.email', 'ignored-build@example.invalid');
  git(repository, 'remote', 'add', 'origin', `file://${remote}`);

  write(repository, 'frontend/index.html', '<main>baseline</main>\n');
  write(repository, 'backend/README.md', 'backend baseline\n');
  write(repository, 'docs/README.md', 'docs baseline\n');
  git(repository, 'add', '.');
  git(repository, 'commit', '-m', 'baseline deployment');
  const baselineSha = git(repository, 'rev-parse', 'HEAD');
  git(repository, 'push', '-u', 'origin', 'main');

  return { directory, repository, remote, baselineSha };
}

function commitFile(repository, relativePath, content, message) {
  write(repository, relativePath, content);
  git(repository, 'add', relativePath);
  git(repository, 'commit', '-m', message);
  return git(repository, 'rev-parse', 'HEAD');
}

function runIgnoredBuild(repository, previousSha, currentSha, extraEnv = {}) {
  const frontendRoot = path.join(repository, 'frontend');
  mkdirSync(frontendRoot, { recursive: true });
  return spawnSync(process.execPath, [scriptPath], {
    cwd: frontendRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      VERCEL_GIT_PREVIOUS_SHA: previousSha,
      VERCEL_GIT_COMMIT_SHA: currentSha,
      ...extraEnv,
    },
  });
}

function createGitShim(directory) {
  const shimDirectory = path.join(directory, 'git-shim');
  mkdirSync(shimDirectory, { recursive: true });
  const realGitPath = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
  const shimPath = path.join(shimDirectory, 'git');
  writeFileSync(
    shimPath,
    `#!/bin/sh
if [ "$1" = "diff" ]; then
  echo "simulated git diff failure" >&2
  exit 2
fi
exec "${realGitPath}" "$@"
`,
  );
  chmodSync(shimPath, 0o755);
  return shimDirectory;
}

function cleanup(fixture) {
  rmSync(fixture.directory, { recursive: true, force: true });
}

test('docs-only changes skip the frontend build', () => {
  const fixture = createFixture();
  try {
    const currentSha = commitFile(fixture.repository, 'docs/release.md', 'docs only\n', 'docs only');
    const result = runIgnoredBuild(fixture.repository, fixture.baselineSha, currentSha);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /skip build/);
  } finally {
    cleanup(fixture);
  }
});

test('backend-only changes skip the frontend build', () => {
  const fixture = createFixture();
  try {
    const currentSha = commitFile(fixture.repository, 'backend/src/Service.java', 'class Service {}\n', 'backend only');
    const result = runIgnoredBuild(fixture.repository, fixture.baselineSha, currentSha);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /skip build/);
  } finally {
    cleanup(fixture);
  }
});

test('frontend-only changes continue the build', () => {
  const fixture = createFixture();
  try {
    const currentSha = commitFile(fixture.repository, 'frontend/src/main.ts', 'export const changed = true;\n', 'frontend only');
    const result = runIgnoredBuild(fixture.repository, fixture.baselineSha, currentSha);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /changes detected/);
  } finally {
    cleanup(fixture);
  }
});

test('mixed frontend and backend changes continue the build', () => {
  const fixture = createFixture();
  try {
    write(fixture.repository, 'frontend/src/main.ts', 'export const changed = true;\n');
    write(fixture.repository, 'backend/src/Service.java', 'class Service { int version = 2; }\n');
    git(fixture.repository, 'add', '.');
    git(fixture.repository, 'commit', '-m', 'mixed frontend and backend');
    const currentSha = git(fixture.repository, 'rev-parse', 'HEAD');
    const result = runIgnoredBuild(fixture.repository, fixture.baselineSha, currentSha);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /changes detected/);
  } finally {
    cleanup(fixture);
  }
});

test('multi-commit pushes compare from the last successful deployment, not HEAD parent', () => {
  const fixture = createFixture();
  try {
    commitFile(fixture.repository, 'frontend/src/main.ts', 'export const changed = true;\n', 'frontend change in first commit');
    const currentSha = commitFile(fixture.repository, 'docs/release.md', 'later docs-only commit\n', 'docs-only tip commit');
    const result = runIgnoredBuild(fixture.repository, fixture.baselineSha, currentSha);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /changes detected/);
  } finally {
    cleanup(fixture);
  }
});

test('missing local baseline history is fetched by exact SHA before classification', () => {
  const fixture = createFixture();
  try {
    const currentSha = commitFile(fixture.repository, 'backend/src/Service.java', 'class Service {}\n', 'backend only');
    git(fixture.repository, 'push', 'origin', 'main');

    const shallowClone = path.join(fixture.directory, 'shallow-clone');
    execFileSync('git', ['clone', '--depth=1', `file://${fixture.remote}`, shallowClone], { encoding: 'utf8', stdio: 'pipe' });
    assert.throws(() => git(shallowClone, 'cat-file', '-e', `${fixture.baselineSha}^{commit}`));

    const result = runIgnoredBuild(shallowClone, fixture.baselineSha, currentSha);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /fetching exact SHA/);
    assert.equal(git(shallowClone, 'cat-file', '-e', `${fixture.baselineSha}^{commit}`), '');
  } finally {
    cleanup(fixture);
  }
});

test('fetch failure fails open and continues the build', () => {
  const fixture = createFixture();
  try {
    const currentSha = commitFile(fixture.repository, 'backend/src/Service.java', 'class Service {}\n', 'backend only');
    git(fixture.repository, 'push', 'origin', 'main');

    const shallowClone = path.join(fixture.directory, 'shallow-clone');
    execFileSync('git', ['clone', '--depth=1', `file://${fixture.remote}`, shallowClone], { encoding: 'utf8', stdio: 'pipe' });
    git(shallowClone, 'remote', 'set-url', 'origin', `file://${path.join(fixture.directory, 'missing-origin.git')}`);

    const result = runIgnoredBuild(shallowClone, fixture.baselineSha, currentSha);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /fail open and continue build/);
  } finally {
    cleanup(fixture);
  }
});

test('missing previous deployment SHA fails open and continues the first build', () => {
  const fixture = createFixture();
  try {
    const currentSha = commitFile(fixture.repository, 'docs/first-deploy.md', 'first deployment\n', 'first deployment');
    const result = runIgnoredBuild(fixture.repository, '', currentSha);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /first deployment\/unknown baseline, continue build/);
  } finally {
    cleanup(fixture);
  }
});

test('vite.config.ts changes continue the frontend build', () => {
  const fixture = createFixture();
  try {
    const currentSha = commitFile(
      fixture.repository,
      'frontend/vite.config.ts',
      'export default { build: { sourcemap: true } };\\n',
      'change Vite build configuration',
    );
    const result = runIgnoredBuild(fixture.repository, fixture.baselineSha, currentSha);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /changes detected/);
  } finally {
    cleanup(fixture);
  }
});

test('frontend package-lock.json changes continue the frontend build', () => {
  const fixture = createFixture();
  try {
    const currentSha = commitFile(
      fixture.repository,
      'frontend/package-lock.json',
      '{"lockfileVersion":3,"packages":{"":{"devDependencies":{"vite":"changed"}}}}\\n',
      'change frontend dependency lockfile',
    );
    const result = runIgnoredBuild(fixture.repository, fixture.baselineSha, currentSha);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /changes detected/);
  } finally {
    cleanup(fixture);
  }
});

test('git diff failure fails open with exit code 1', () => {
  const fixture = createFixture();
  try {
    const currentSha = commitFile(
      fixture.repository,
      'backend/src/Service.java',
      'class Service {}\\n',
      'backend-only change before simulated diff failure',
    );
    const shimDirectory = createGitShim(fixture.directory);
    const result = runIgnoredBuild(fixture.repository, fixture.baselineSha, currentSha, {
      PATH: `${shimDirectory}${path.delimiter}${process.env.PATH || ''}`,
    });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /simulated git diff failure/);
    assert.match(result.stderr, /fail open and continue build/);
  } finally {
    cleanup(fixture);
  }
});

