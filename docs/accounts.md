# Accounts and access

The cookbook is an open library: anyone reads it, and anyone can create an account and add to it.

## Who can do what

| Action                                                                  | Visitor | Member    | Admin |
| ----------------------------------------------------------------------- | ------- | --------- | ----- |
| Read, browse and search recipes; open the REST read routes; print       | Yes     | Yes       | Yes   |
| Use the shopping list (kept in the browser tab)                         | Yes     | Yes       | Yes   |
| Share a recipe, import from a link, photo or text                       | No      | Yes       | Yes   |
| Edit or delete a recipe                                                 | No      | Their own | Any   |
| Keep favorites (a private list per member)                              | No      | Yes       | Yes   |
| Press "I Made This" (a shared tally on the recipe)                      | No      | Yes       | Yes   |
| Use the AI assistant and estimate nutrition (both spend the LLM quota)  | No      | Yes       | Yes   |
| Edit or delete recipes without an author (older recipes, MCP additions) | No      | No        | Yes   |

A recipe page shows who shared it and links to that cook's page (`/cooks/<id>`), which lists their recipes. Only a member's name is public. Their email is never sent to other visitors.

## Where the rules live

- [lib/permissions.ts](../lib/permissions.ts) decides who may change a recipe.
- [lib/actions.ts](../lib/actions.ts) holds the Server Actions. Each one reads the session itself and never accepts a member as an argument. The writes are in [lib/recipe-service.ts](../lib/recipe-service.ts).
- [lib/imports/actions.ts](../lib/imports/actions.ts), `/api/chat` and `/api/nutrition` refuse visitors before any provider call.
- Pages hide controls a viewer cannot use, but hiding is never the protection: [tests/recipe-access.test.ts](../tests/recipe-access.test.ts) calls the actions directly without a session and as another member.

An expired session during a save returns an error in place and keeps the draft; it never redirects away from unsaved work.

## Setup

Accounts use [Better Auth](https://better-auth.com) with email and password. Users and sessions are stored in the app's own PostgreSQL database; there is no outside identity service.

| Variable             | When                      | Value                                                                                                                               |
| -------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`       | Required to build and run | PostgreSQL connection URL. Give Vercel Preview and Production separate pgvector databases.                                          |
| `BETTER_AUTH_SECRET` | Preview and Production    | Generate a separate secret for each environment with `openssl rand -base64 32`. Changing it signs everyone out in that environment. |
| `BETTER_AUTH_URL`    | Optional                  | The canonical origin, for a host the app cannot work out. Leave unset on Vercel and locally.                                        |

For a private PostgreSQL certificate, set the server-only `DATABASE_SSL_CA` to the trusted public PEM certificate, including line breaks. Use `sslmode=verify-full` in `DATABASE_URL` and omit other TLS options. The app verifies the certificate and hostname. Leave this setting empty for local development or a provider that uses the system trust store. Keep the private key on the database server.

`DATABASE_POOL_MAX` limits each server process to five PostgreSQL connections by default. Budget for multiple processes and concurrent deployments when sizing the database role. On Vercel, route bundles in one process share the pool and [Vercel’s pool helper](https://vercel.com/kb/guide/connection-pooling-with-functions) lets idle connections close after five seconds before the function suspends. Other hosts retain the 30-second idle timeout.

Without `BETTER_AUTH_URL`, sign-in accepts requests only from the deployment's own hosts (`VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_BRANCH_URL`, `VERCEL_URL`, `RAILWAY_PUBLIC_DOMAIN`), or from localhost when none of those is set. A custom domain that is not the Vercel production domain needs `BETTER_AUTH_URL`.

Migrations are applied by hand: neither the build nor CI runs them against Preview or Production. Merging to `main` deploys to Production, so when a pull request adds a folder under `prisma/migrations`, run `pnpm db:migrate:deploy` against the Production database **before merging it**, and against the Preview database before testing the preview. Keep each migration additive so the code that is still deployed keeps working against the new schema. `pnpm db:migrate:status` lists the migrations a database is missing. The `open_library_accounts` migration adds the account tables and one nullable column.

The Prisma CLI uses its own connection settings. For migrations over a private TLS connection, use a separate migration login and set `sslmode=require`, `sslaccept=strict` and `sslcert` to the public certificate path in the migration URL. This is also why the build doesn't migrate: a Vercel build has only the app's `DATABASE_URL`, whose certificate comes from `DATABASE_SSL_CA`, not this login and a certificate file.

## Admins

New accounts are members. An admin is promoted in the database; there is no screen for it, and no request can set a role.

```sql
UPDATE "user" SET role = 'admin' WHERE email = 'you@example.com';
```

The role is cached in the session for up to five minutes. Sign out and back in to use it at once.

## Moving a cookbook that had no accounts

Recipes saved before accounts have no author, so only an admin can change them and their page reads "From the kitchen's original collection". To hand them to a member, create that account first, then:

```sql
UPDATE "Recipe"
SET "createdById" = (SELECT id FROM "user" WHERE email = 'you@example.com')
WHERE "createdById" IS NULL;
```

The old cookbook had one favorite flag shared by everyone. The column (`"Recipe"."isFavorite"`) is still in the database and the app no longer reads it. To carry those favorites into one member's list:

```sql
INSERT INTO "Favorite" ("userId", "recipeId")
SELECT (SELECT id FROM "user" WHERE email = 'you@example.com'), id
FROM "Recipe"
WHERE "isFavorite"
ON CONFLICT DO NOTHING;
```

## Known limits

- **No password reset and no email verification.** The app sends no email. A member who forgets their password needs a new account or a manual fix in the database. Anyone can sign up with an address they do not own, so an email here proves nothing about a person.
- **No moderation tools.** An admin can edit or delete any recipe. There is no reporting, blocking or account removal screen. Deleting a `"user"` row keeps their recipes and removes the byline.
- **Sign-in attempts are rate limited** per client address (three attempts in ten seconds), counted in the database. Recipe sharing itself has no per-member limit.
- **MCP is separate.** `/api/mcp` still uses its bearer token. Recipes it adds have no author.
- **Rating and the cooked count belong to the recipe**, not to each member.
