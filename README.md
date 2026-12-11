# Card-32

<img src="https://mir-cdn.behance.net/v1/rendition/project_modules/1400/57b721156406329.6366812712504.png" alt="screenshot" />

The design, rules and protocol are described in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Development

Requirements: Node 24 (see `.nvmrc`; Node 22.12+ works) and pnpm. This repo uses pnpm, not npm or Yarn. Corepack, which ships with Node, provides the pinned pnpm version:

```sh
corepack enable pnpm   # once per machine; puts pnpm on your PATH
pnpm install
```

If `pnpm dev` (or `npm run dev`) stops with `Unable to find package manager binary`, pnpm isn't on your PATH yet: run `corepack enable pnpm`. If that fails for lack of permissions, run it in an administrator terminal, or install pnpm with `npm install -g pnpm`.

| Command              | What it does                         |
| -------------------- | ------------------------------------ |
| `pnpm dev`           | Run all apps in watch mode           |
| `pnpm test`          | Run all tests                        |
| `pnpm test:coverage` | Run all tests with coverage          |
| `pnpm typecheck`     | Type-check every package             |
| `pnpm lint`          | Lint and check formatting (Biome)    |
| `pnpm format`        | Fix lint and formatting issues       |
| `pnpm build`         | Build everything                     |
| `pnpm check`         | Lint, then typecheck, test and build |

`pnpm dev` starts the game server on http://localhost:5000 and the web app on http://localhost:5173. Open the web app in up to four tabs to play: each tab is a separate player. Optional settings are in `apps/server/.env.example` and `apps/web/.env.example`.

## Workspace

| Path                | Package             | Purpose                                             |
| ------------------- | ------------------- | --------------------------------------------------- |
| `packages/engine`   | `@card-32/engine`   | Game rules as a pure state machine                  |
| `packages/protocol` | `@card-32/protocol` | Shared zod schemas, socket event types, error codes |
| `apps/server`       | `@card-32/server`   | Socket.IO game server                               |
| `apps/web`          | `@card-32/web`      | React client                                        |

## Attribution

<a href="https://fontawesome.com/icons" title="Card 32 game icons">Icons from Font Awesome</a>
<br />
<a href="https://www.flaticon.com/free-icons/card-game" title="Card 32 game icons">Logo & favicon from Freepik - Flaticon</a>

Copyright © 2022. All Rights Reserved by Saiful Islam Shihab.
