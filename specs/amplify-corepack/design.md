# Design: Amplify production build installs dependencies with Corepack

Requirements: `specs/amplify-corepack/requirements.md`. Item: https://github.com/Wyifei/outline/issues/4

## Evidence from the repo

| Fact | Source |
|---|---|
| Yarn 4.11.0 is pinned through Corepack | `package.json:393` |
| Node 24 is the repo's version | `.nvmrc:1` |
| `engines.node` allows 20.12, 22 and 24 | `package.json:43-45` |
| Production build script | `package.json:11`: `yarn clean && yarn vite:build && yarn build:i18n && yarn build:server` |
| `heroku-postbuild` adds `yarn db:migrate` | `package.json:24` |
| Web app output | `vite.config.ts:164`, `outDir: "./build/app"` |
| Server, shared and plugin output | `build.js:44`, `build.js:47`, `build.js:52-68`, `-d ./build/server`, `-d ./build/shared`, `./build/plugins/<name>/...` |
| `package.json` is copied into the build | `build.js:81`, `cp package.json ./build` |
| Dependencies live in `node_modules` | `.yarnrc.yml:1`, `nodeLinker: node-modules` |
| CI enables Corepack, selects Node 24, then installs | `.github/workflows/ci.yml:25-40`, `corepack enable`, `node-version: 24.x`, `yarn install --immutable` |
| Docker build does the same, then `yarn build` | `Dockerfile.base:12-18` |
| No Amplify definition exists | repo root listing |

## Approach

Add `amplify.yml`. Amplify reads it from the repo root and it replaces the default build spec, so the failing default `yarn install` no longer runs. The commands mirror CI and `Dockerfile.base`, so no new install or build mechanism is introduced.

Reuse check: the existing mechanisms are the CI job and `Dockerfile.base`. Neither can run on Amplify, so the install sequence is repeated in `amplify.yml`. Alternatives rejected: setting a build image with Yarn 4 preinstalled (needs Amplify console access the factory lacks, and is not versioned in the repo); calling `heroku-postbuild` (runs migrations, which need a database).

### `amplify.yml`

```yaml
version: 1
frontend:
  phases:
    preBuild:
      commands:
        - nvm install 24
        - nvm use 24
        - corepack enable
        - yarn install --immutable
    build:
      commands:
        - yarn build
  artifacts:
    baseDirectory: build
    files:
      - "**/*"
  cache:
    paths:
      - node_modules/**/*
```

How each requirement is met:

| Requirement | Design element |
|---|---|
| R1 | Single file, `version: 1`, `frontend` section. No other file is touched. |
| R2 | `nvm install 24` and `nvm use 24` are the first `preBuild` commands. Amplify runs commands in order and stops at the first non-zero exit, so a failed `nvm` command fails the build. |
| R3 | `corepack enable` runs after `nvm use 24` and before `yarn install`. Corepack then resolves the version in `package.json:393`, so `yarn --version` prints `4.11.0`. |
| R4 | `yarn install --immutable`, the same flags as `.github/workflows/ci.yml:40`. |
| R5 | `yarn build` in the `build` phase. No migration command. |
| R6 | `baseDirectory: build` with `**/*` covers every directory `build.js` and `vite.config.ts` write. `node_modules/**/*` matches `nodeLinker: node-modules`. |

## Error handling

Every command exits non-zero on failure and Amplify fails the build at that command. There is no `|| true` and no fallback, so a wrong Node version, a Corepack failure or a lockfile mismatch cannot pass silently.

## Testing

- CI: unchanged and green on the PR. It does not execute `amplify.yml`.
- A reviewer can check the file against R1 to R6 by reading it.
- Real verification is a production redeploy by a person from the merged commit. The log should show `yarn --version` resolving through Corepack (the install step passing is the done-when) and then `yarn build` completing. The factory cannot run an Amplify build.

## Open questions

These cannot be settled from the repo and need someone with access to the Amplify app.

1. **Hosting model.** `build/` holds the compiled server as well as the web app (`build/app`). The server renders the app's `index.html` at runtime (`server/routes/app.ts:54-70`), so a static Amplify site serving `build` is not a working Outline instance by itself. The item asks for "the artifacts and cache paths that build produces", so this design publishes `build`. Whether Amplify should publish `build` or `build/app`, or whether a different host serves the server, is a question for the item's author. Changing `baseDirectory` is the only edit that changes.
2. **Node selection command.** `nvm install 24` assumes the Amplify build image has `nvm`, which is Amplify's documented way to choose a Node version, and that the image can download Node. If the app uses a custom image without `nvm`, the command fails at R2.3. The Node version is written twice, in `.nvmrc` and in `amplify.yml`. `nvm install` with no argument reads `.nvmrc` and would remove the duplicate, but it is not verified on Amplify's image.
3. **Build resources.** `Dockerfile.base:10` sets `NODE_OPTIONS="--max-old-space-size=24000"` and line 9 installs `cmake` before `yarn install`. Whether the Amplify image needs either is unknown. The design adds neither because the item says to change nothing else. If the install or Vite build fails for memory or a missing native toolchain, the build log will say which.
4. **Environment variables.** `yarn build` may read variables such as `CDN_URL`, which `Dockerfile.base:17` passes as a build argument. Whether the Amplify app defines them is unknown, and they belong in the Amplify console, not in `amplify.yml`.
5. **Yarn cache.** Yarn 4 uses a global cache outside the working tree by default, so only `node_modules` is cached. Caching the Yarn cache folder needs a configured path outside the repo and is left out.
