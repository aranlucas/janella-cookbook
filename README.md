# Janella Cookbook

[![CI](https://github.com/aranlucas/janella-cookbook/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/aranlucas/janella-cookbook/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/github/license/aranlucas/janella-cookbook)](LICENSE)

![Janella Cookbook logo, an open recipe book with a whisk](public/logo-bg.png)

A personal family cookbook: save the recipes you cook, import new ones, and find them again when someone asks “What should we make tonight?” Next.js on Vercel; PostgreSQL + pgvector and a [FreeLLMAPI](https://freellmapi-production-1175.up.railway.app) service on Railway.

## Features

- **Add recipes** by hand or import a website, YouTube video, pasted text or recipe-card photo. Imports open as an editable draft first.
- **Recipe pages** hold ingredients, steps, times, notes, rating, favorite, a “made this” count and estimated nutrition.
- **Browse and search** by course or cuisine, favorites, or keyword plus semantic search.
- **Shopping list** filled from recipe pages. It lives in the browser tab (`sessionStorage`) and is gone when the tab closes.
- **AI assistant** (`/chat`) for cooking help and grocery ordering. It signs in with OAuth (`lib/mcp-oauth.ts`, `app/callback`) to a separate meal-planner MCP service for store, pantry and cart tools. It cannot see your saved recipes.
- **MCP endpoint** (`/api/mcp`) so an assistant can list, read and add recipes.

## Run locally

You need the Node.js version in `.nvmrc`, the pnpm version pinned in `package.json`, and PostgreSQL with the pgvector extension.

```sh
pnpm install
cp .env.example .env    # set DATABASE_URL to a local development database
pnpm db:push            # create the schema (local databases only)
pnpm dev
```

Open <https://janella-cookbook.localhost> ([Portless](https://github.com/vercel-labs/portless) may ask for `sudo` on first run).

AI features need `FREELLM_API_KEY` in `.env.local` (FreeLLMAPI → Keys → Unified API key). Without it, manual entry, structured website imports and keyword search still work. [.env.example](.env.example) lists every setting; [lib/env.ts](lib/env.ts) validates them.

Embeddings default to `bge-m3`. To switch an existing database from `embeddinggemma-300m` and backfill vectors with `pnpm embeddings:reindex`, follow the [embedding migration runbook](docs/embedding-migration.md).

## MCP endpoint

Set `MCP_API_TOKEN` to a random secret (`openssl rand -hex 32`) and send it as `Authorization: Bearer <token>`. No server token: 503. Missing or wrong client token: 401. There is no OAuth for this endpoint.

```json
{
  "mcpServers": {
    "janella-cookbook": {
      "url": "https://janella-cookbook.vercel.app/api/mcp",
      "headers": { "Authorization": "Bearer <your MCP_API_TOKEN>" }
    }
  }
}
```

| Tool           | What it does                                                                                                                                                                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_recipes` | Returns summaries with slugs and recipe page paths. Supports keyword `query`, `cuisine`, `course`, `difficulty`, `tag` (slug), `isFavorite`, and `maxTime`. Pagination uses `limit` (default 20, maximum 100) and `offset`, with total count and `hasMore`. |
| `get_recipe`   | Takes a `slug` and returns the full recipe, including ordered ingredients and instructions, tags, images, notes, and cooking history.                                                                                                                       |
| `add_recipe`   | Saves a complete recipe using the app's validation, transaction, search indexing, and page refresh logic. Requires `title`, `ingredients`, and `instructions`; accepts optional recipe metadata and a `saveKey` UUID for retry protection.                  |

Times are in minutes and array order sets ingredient and step order. Send a new `saveKey` UUID per recipe and reuse it only to retry the same save.

## Checks

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
```

To run the database and concurrency tests that CI enables, set `DATABASE_URL` to a throwaway pgvector database, then run:

```sh
pnpm db:push
RUN_EMBEDDING_DB_TESTS=1 RUN_EMBEDDING_CONCURRENCY_TESTS=1 pnpm test
```

Browser tests write recipes, so use an **isolated development database**:

```sh
pnpm exec playwright install --with-deps --only-shell chromium
pnpm build
pnpm test:e2e    # Playwright, starts the built app
```

Live import tests need `LIVE_IMPORT_TESTS=1` and a FreeLLMAPI key. For deployed previews see [deployment E2E checks](docs/deployment-e2e.md).

## Access boundary

The app has no user accounts. Pages, REST routes (`/api/recipes`, `/api/search`, `/api/filters`, `/api/nutrition`, `/api/schema`, `/api/chat`) and the save, edit and delete actions are open to anyone who can reach the site. Only `/api/mcp` checks a token. Keep Vercel deployment protection on.
