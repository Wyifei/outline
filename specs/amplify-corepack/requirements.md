# Requirements: Amplify production build installs dependencies with Corepack

Item: https://github.com/Wyifei/outline/issues/4

## Problem

The AWS Amplify production build (app `outline`, environment `production`, us-east-1, deployment `m0pxkvb0nj`) ends in `BUILD_FAILED` at `yarn install`. The repo has no `amplify.yml`, so Amplify runs its default build spec with the image's global Yarn 1.22.22. `package.json:393` pins `"packageManager": "yarn@4.11.0"`, which Yarn 1 rejects unless Corepack is enabled.

## Desired outcome

Amplify builds the repo with Node 24 and Yarn 4.11.0 resolved through Corepack, and runs the repo's production build.

## Scope

In scope: one new file, `amplify.yml` at the repo root.

Out of scope: application code, `package.json`, `.yarnrc.yml`, `Dockerfile*`, `.github/`, the Amplify app's console settings and environment variables, and deploying. The factory has no access to the Amplify app and does not deploy.

## Requirements

### R1. Build definition exists

`amplify.yml` exists at the repo root and is valid Amplify build spec version 1.

Acceptance criteria:
1. `amplify.yml` is at the repo root, and `version` is `1`.
2. The file parses as YAML.
3. No other file in the repo changes.

### R2. Node 24 is active before any Yarn or Node command

Acceptance criteria:
1. A `preBuild` command selects Node 24, the major version in `.nvmrc:1`.
2. That command precedes `corepack enable` and every `yarn` command.
3. If Node 24 cannot be selected, the build fails at that command rather than continuing on another Node version.

### R3. Corepack is enabled before any Yarn command

Acceptance criteria:
1. `corepack enable` runs before the first `yarn` command.
2. After it, `yarn --version` in the repo root prints `4.11.0`.
3. If `corepack enable` fails, the build fails at that command.

### R4. Dependencies install from the lockfile

Acceptance criteria:
1. The install command is `yarn install --immutable`.
2. When `yarn.lock` does not match `package.json`, the install fails and the build stops (`--immutable` behavior).
3. The install command does not use `--no-immutable`, `--force` or any flag that skips lockfile checks.

### R5. Build uses the repo's production build

Acceptance criteria:
1. The `build` phase runs `yarn build`, the `package.json:11` script.
2. The build phase does not run `yarn db:migrate`. `heroku-postbuild` (`package.json:24`) is not used because it runs migrations, which need a database and are outside this item.
3. A non-zero exit from `yarn build` fails the build.

### R6. Artifacts and cache match what the build produces

Acceptance criteria:
1. `artifacts.baseDirectory` is `build`, and `artifacts.files` is `**/*`. `yarn build` writes `build/app`, `build/server`, `build/shared`, `build/plugins` and `build/package.json`.
2. `cache.paths` lists `node_modules/**/*` and nothing outside the working tree.
3. No secret, credential or `.env` file is referenced in `amplify.yml`.

## What must stay unchanged

- CI (`.github/workflows/ci.yml`) and the `Dockerfile` build are not modified.
- `yarn build` output is identical to what it produces today.
- Self-hosted and Docker installs are unaffected, since Amplify reads only `amplify.yml`.

## Verification

- Automated: the repo's CI passes on the PR. CI does not run `amplify.yml`.
- Manual (a person): redeploy production from the merged commit and confirm the install step passes. R2 to R6 are checked by that build log.
