# Janella Cookbook

[![CI](https://github.com/aranlucas/janella-cookbook/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/aranlucas/janella-cookbook/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/github/license/aranlucas/janella-cookbook)](LICENSE)

[Browse Janella’s recipes](https://cookbook.lucasarango.space/) · [Explore categories](https://cookbook.lucasarango.space/categories)

Anyone can read a recipe and cook along. Invited cooks can add recipes and share them with everyone. The library runs on Next.js with PostgreSQL and pgvector. [ZeroRouter](https://router.lucasarango.space/) powers recipe intake and embeddings.

![An open recipe book with a painted tomato, whisk and sprigs of basil.](docs/images/cover.jpg)

## Run locally

You need the Node.js version in `.node-version`, the pnpm version pinned in `package.json`, and PostgreSQL with the pgvector extension.

```sh
pnpm install
echo 'DATABASE_URL="postgresql://user:pass@localhost:5432/cookbook?schema=public"' > .env    # your local development database
pnpm db:push            # create the schema (local databases only)
NO_INFISICAL=true pnpm dev
```

Open <https://janella-cookbook.localhost> ([Portless](https://github.com/vercel-labs/portless) may ask for `sudo` on first run).

Put optional values in `.env.local`; [.env.schema](.env.schema) describes each one. Without `NO_INFISICAL=true`, `pnpm dev` gets secrets from the maintainer's Infisical, using a login in the macOS Keychain. AI features need `ZEROROUTER_API_KEY`; manual entry, structured website imports and keyword search work without it.

### Sign-in

Reading works without sign-in. To enable it, create a confidential web client in [Auth operator](https://auth.lucasarango.space/account/operator) with authorization code, PKCE, `client_secret_basic` and scopes `openid profile email`. Register exactly `<origin>/api/auth/callback/sidequest`; for local development that is `https://janella-cookbook.localhost/api/auth/callback/sidequest`, without a tunnel. Then set the four `BETTER_AUTH_*` variables. Use separate clients, secrets and databases for Preview and Production. Set the client's **Back-channel logout URL** to `<origin>/api/auth/backchannel-logout`. A verified logout notice from shared Auth (sign-out or ban) deletes that cook's sessions here; a browser can keep using its cached session cookie for up to 5 minutes.

Public sign-up is closed: a cook needs a shared Auth account first, which an operator creates with `pnpm run create-user <email> "<name>"` in `sidequest-labs/auth`. Admins are promoted in the database: `UPDATE "user" SET role = 'admin' WHERE id = 'local-user-id';`

## MCP endpoint

Connect an OAuth-capable assistant to `https://janella-cookbook.vercel.app/api/mcp` and approve `cookbook:access`. Tools: `list_recipes`, `get_recipe` and `add_recipe`. Send a new `saveKey` UUID per added recipe and reuse it only to retry the same save.

## Checks

`pnpm check` runs what CI runs, in about a minute. It needs Docker running but no `.env` file or secrets, and never uses your `DATABASE_URL`.

```sh
pnpm exec playwright install --only-shell chromium    # once; add --with-deps on Linux
pnpm check
```

Without Docker, `pnpm test --project unit` runs everything except the database suites. Set `PORT` if 3000 is taken. Live import tests need `LIVE_IMPORT_TESTS=1` and a ZeroRouter key.

To test a deployment, run the **E2E Tests** workflow with `deployment_url`. Locally, set `PLAYWRIGHT_BASE_URL` and `VERCEL_AUTOMATION_BYPASS_SECRET`, then run `pnpm test:e2e:deployment`. Remove `playwright/.cache/deployment.json` afterward; never commit or upload it.

## Deploy

Production uses [cookbook.lucasarango.space](https://cookbook.lucasarango.space/). An explicit `NEXT_PUBLIC_SITE_URL` overrides the canonical URL for page metadata. Keep preview overrides scoped to their environment.

Merging to `main` deploys to Production, but migrations are applied by hand. Run `pnpm db:migrate:deploy` against Production **before merging** a new migration, and against Preview before testing it. Keep migrations additive so the deployed code keeps working. Never use `db:push` on Production. Over a private TLS connection, use a separate migration login with `sslmode=require`, `sslaccept=strict` and `sslcert` in the migration URL.

Changing `ZEROROUTER_EMBEDDING_MODEL` needs a reindex: `pnpm embeddings:reindex --limit=100` is a dry run, then repeat `pnpm embeddings:reindex --write --limit=25` until `candidates` is zero.
