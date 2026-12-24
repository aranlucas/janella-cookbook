# Janella Cookbook

[![CI](https://github.com/aranlucas/janella-cookbook/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/aranlucas/janella-cookbook/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/github/license/aranlucas/janella-cookbook)](LICENSE)

![Janella Cookbook logo, an open recipe book with a whisk](public/logo-bg.png)

An open recipe library: anyone can read and cook from it, and invited cooks can share their own recipes. Save the recipes you cook, import new ones, and find them again when someone asks “What should we make tonight?” Next.js on Vercel; PostgreSQL + pgvector on Railway, and [ZeroRouter](https://zerorouter.fly.dev) for AI models.

## Features

- **Accounts by invitation.** Reading needs no account. Signing in with shared Auth lets a cook share recipes, keep their own favorites and use the assistant. Each recipe is edited only by the cook who shared it. See [accounts and access](docs/accounts.md).
- **Share recipes** by hand or import a website, YouTube video, pasted text or recipe-card photo. Imports open as an editable draft first.
- **Recipe pages** hold ingredients that scale to the servings you choose, steps, times, notes, rating, who shared it, a “made this” count and estimated nutrition.
- **Cook mode** shows a recipe one step at a time in large type, with the ingredients each step uses at your servings. It keeps the screen awake, starts timers from the times in a step, and rings on whichever page you are on. The step, servings and timers stay on the device for 12 hours (`localStorage`), so a reload or Back loses nothing. No account needed.
- **Cook pages** (`/cooks/<id>`) list everything one member has shared.
- **Browse and search** by course or cuisine, or keyword plus semantic search.
- **Shopping list** filled from recipe pages. It lives in the browser tab (`sessionStorage`) and is gone when the tab closes.
- **AI assistant** (`/chat`, members only) for cooking help and grocery ordering. It signs in with OAuth (`lib/mcp-oauth.ts`, `app/callback`) to a separate meal-planner MCP service for store, pantry and cart tools. It cannot see your saved recipes.
- **MCP endpoint** (`/api/mcp`) so an assistant can list, read and add recipes.

## Run locally

You need the Node.js version in `.node-version`, the pnpm version pinned in `package.json`, and PostgreSQL with the pgvector extension.

```sh
pnpm install
echo 'DATABASE_URL="postgresql://user:pass@localhost:5432/cookbook?schema=public"' > .env    # your local development database
pnpm db:push            # create the schema (local databases only)
pnpm dev
```

Open <https://janella-cookbook.localhost> ([Portless](https://github.com/vercel-labs/portless) may ask for `sudo` on first run).

Reading works without an OAuth client. Public sign-up is closed. For sign-in, register a shared Auth web client and set `BETTER_AUTH_URL`, `BETTER_AUTH_CLIENT_ID`, `BETTER_AUTH_CLIENT_SECRET` and `BETTER_AUTH_SECRET`. For invitations and migration, see [accounts and access](docs/accounts.md).

`pnpm dev` checks the variables in [.env.schema](.env.schema) with [Varlock](https://varlock.dev) and gets secrets from Infisical through `devsecrets`, a script in the maintainer's homelab repo. Without `devsecrets`, run `NO_DEVSECRETS=true pnpm dev` and put your own values in `.env.local`.

AI features need `ZEROROUTER_API_KEY`, an app key from [ZeroRouter](https://zerorouter.fly.dev) that starts with `sk-cp-`. Without it, manual entry, structured website imports and keyword search still work.

The pool size, router URL and embedding model default to the values in [lib/env.ts](lib/env.ts). To override one, set it in `.env.local`.

Embeddings default to `bge-m3`. To switch an existing database from `embeddinggemma-300m` and backfill vectors with `pnpm embeddings:reindex`, follow the [embedding migration runbook](docs/embedding-migration.md).

## MCP endpoint

Connect an OAuth-capable assistant to `https://janella-cookbook.vercel.app/api/mcp`. The client discovers shared Auth at `/.well-known/oauth-protected-resource/api/mcp`, registers and asks the cook to approve `cookbook:access`. Use the endpoint URL as the resource. Static bearer secrets no longer work.

| Tool           | What it does                                                                                                                                                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_recipes` | Returns summaries with slugs and recipe page paths. Supports keyword `query`, `cuisine`, `course`, `difficulty`, `tag` (slug), and `maxTime`. Pagination uses `limit` (default 20, maximum 100) and `offset`, with total count and `hasMore`. |
| `get_recipe`   | Takes a `slug` and returns the full recipe, including ordered ingredients and instructions, tags, images, notes, cooking history, and `sharedBy`.                                                                                             |
| `add_recipe`   | Saves a complete recipe using the app's validation, transaction, search indexing, and page refresh logic. Requires `title`, `ingredients`, and `instructions`; accepts optional recipe metadata and a `saveKey` UUID for retry protection.    |

Times are in minutes and array order sets ingredient and step order. Send a new `saveKey` UUID per recipe and reuse it only to retry the same save.

## Checks

`pnpm check` runs what CI runs: lint, formatting, types, Vitest, then a production build tested in Playwright. It takes about a minute and needs no `.env` file or secrets.

```sh
pnpm exec playwright install --only-shell chromium    # once; add --with-deps on Linux
pnpm check
```

Docker must be running. Vitest and Playwright each start their own pgvector database on a free port, apply the migrations and remove it afterwards; they never use your `DATABASE_URL`. Without Docker, `pnpm test --project unit` runs everything except the database suites. Playwright serves the app on port 3000; set `PORT` if that is taken.

`pnpm check` does not cover live imports or deployed previews. Live import tests need `LIVE_IMPORT_TESTS=1` and a ZeroRouter key. For deployed previews see [deployment E2E checks](docs/deployment-e2e.md).

## Access boundary

Reading is public: pages and the read routes (`/api/recipes`, `/api/search`, `/api/filters`, `/api/schema`) need no account. Every write and every route that spends LLM quota (sharing and importing, edit, delete, favorites, the cooked count, `/api/chat`, `/api/nutrition`) needs a signed-in member, and a recipe is changed only by the cook who shared it or an admin. `/api/mcp` requires a scoped shared Auth access token. The full rules, setup and known limits are in [accounts and access](docs/accounts.md).
