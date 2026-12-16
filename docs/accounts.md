# Accounts and access

Anyone can read the library. Accounts are by invitation through shared Auth. Public sign-up is closed.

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

Better Auth keeps users, roles and sessions in cookbook PostgreSQL. The only provider is `sidequest`. Any shared Auth user can join on first sign-in. Signing out ends the cookbook session only.

At [Auth operator](https://auth.aranlucas.workers.dev/account/operator), choose **Create client** for each environment. Use confidential web clients, authorization code with PKCE, `client_secret_basic`, scopes `openid profile email` and no post-logout redirects. Register only the exact callback for that environment.

- Production uses `https://janella-cookbook.vercel.app/api/auth/callback/sidequest`.
- Local development requires an HTTPS tunnel on a non-loopback host. Replace the example host in `https://cookbook.dev.example.com/api/auth/callback/sidequest` with your assigned host.
- For Preview, assign the stable alias `janella-cookbook-preview-aranlucas-projects.vercel.app` before registering `https://janella-cookbook-preview-aranlucas-projects.vercel.app/api/auth/callback/sidequest`. Leave sign-in disabled on transient hosts. Never share production credentials with previews.

Set these server variables in Vercel per environment or in local `.env`.

| Variable                    | When                      | Value                                                                                                                               |
| --------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`              | Required to build and run | PostgreSQL connection URL. Give Vercel Preview and Production separate pgvector databases.                                          |
| `BETTER_AUTH_SECRET`        | Preview and Production    | Generate a separate secret for each environment with `openssl rand -base64 32`. Changing it signs everyone out in that environment. |
| `BETTER_AUTH_URL`           | Sign-in and MCP           | Canonical origin without the callback path. MCP refuses requests without it.                                                        |
| `BETTER_AUTH_CLIENT_ID`     | Sign-in                   | Shared Auth client ID.                                                                                                              |
| `BETTER_AUTH_CLIENT_SECRET` | Sign-in                   | Corresponding confidential client secret.                                                                                           |

## Invite a cook

1. Check whether the cook already has a shared Auth account. If so, reuse it. Otherwise an operator in `sidequest-labs/auth` sets `D1_ACCOUNT_ID`, `D1_DATABASE_ID` and `D1_API_TOKEN` for the intended remote D1 instance and runs `pnpm run create-user cook@example.test "Cook Name"` with the cook's details. Omit `--admin`. Save the generated password in a password manager and deliver it securely to the cook. Auth sends no invitation email.
2. For a returning cookbook member, complete the mapping below before first sign-in. For a new cook, send the cookbook sign-in link. Their first successful sign-in creates a local member.

## Link existing cooks before cutover

Pause old registration and sign-in during the final mapping. Back up the database. Independently confirm each cook's local `user.id` and shared Auth D1 `user.id` (the OIDC `sub`). Never infer a match from an email or name. Legacy emails were unverified. Keep a private JSON array outside the repo with one entry per user, for example `[{"userId":"local-id","sub":"shared-id"}]`.

With the intended environment's `DATABASE_URL` and any required CA set, preview the count and review the file before applying.

```sh
node --import jiti/register scripts/link-cooks.ts --file /private/cooks.json
node --import jiti/register scripts/link-cooks.ts --file /private/cooks.json --write
```

The transaction adds only missing `sidequest` accounts. Unknown, omitted, duplicate or conflicting mappings abort the operation. Repeat the dry run to confirm zero missing rows. Local IDs, roles, recipe ownership, favorites and recipe-level cooked counts stay in place. Rotate `BETTER_AUTH_SECRET` at cutover to invalidate old sessions. After verifying access, retire the old credential rows and sessions under your retention policy. An unlinked email collision blocks login until the operator resolves it.

## Database and deployment

For a private PostgreSQL certificate, set the server-only `DATABASE_SSL_CA` to the trusted public PEM certificate, including line breaks. Use `sslmode=verify-full` in `DATABASE_URL` and omit other TLS options. The app verifies the certificate and hostname. Leave this setting empty for local development or a provider that uses the system trust store. Keep the private key on the database server.

`DATABASE_POOL_MAX` limits each server process to five PostgreSQL connections by default. Budget for multiple processes and concurrent deployments when sizing the database role. On Vercel, route bundles in one process share the pool and [Vercel’s pool helper](https://vercel.com/kb/guide/connection-pooling-with-functions) lets idle connections close after five seconds before the function suspends. Other hosts retain the 30-second idle timeout.

Without `BETTER_AUTH_URL`, sign-in accepts requests only from the deployment's own hosts (`VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_BRANCH_URL`, `VERCEL_URL`, `RAILWAY_PUBLIC_DOMAIN`), or from localhost when none of those is set. A custom domain that is not the Vercel production domain needs `BETTER_AUTH_URL`.

Migrations are applied by hand: neither the build nor CI runs them against Preview or Production. Merging to `main` deploys to Production, so when a pull request adds a folder under `prisma/migrations`, run `pnpm db:migrate:deploy` against the Production database **before merging it**, and against the Preview database before testing the preview. Keep each migration additive so the code that is still deployed keeps working against the new schema. `pnpm db:migrate:status` lists the migrations a database is missing. The `open_library_accounts` migration adds the account tables and one nullable column.

The Prisma CLI uses its own connection settings. For migrations over a private TLS connection, use a separate migration login and set `sslmode=require`, `sslaccept=strict` and `sslcert` to the public certificate path in the migration URL. This is also why the build doesn't migrate: a Vercel build has only the app's `DATABASE_URL`, whose certificate comes from `DATABASE_SSL_CA`, not this login and a certificate file.

## Admins

New accounts are members. An admin is promoted in the database; there is no screen for it, and no request can set a role.

```sql
UPDATE "user" SET role = 'admin' WHERE id = 'local-user-id';
```

The role is cached in the session for up to five minutes. Sign out and back in to use it at once.

## Moving a cookbook that had no accounts

Recipes saved before accounts have no author, so only an admin can change them and their page reads "From the kitchen's original collection". To hand them to a member, create that account first, then:

```sql
UPDATE "Recipe"
SET "createdById" = 'local-user-id'
WHERE "createdById" IS NULL;
```

The old cookbook had one favorite flag shared by everyone. The column (`"Recipe"."isFavorite"`) is still in the database and the app no longer reads it. To carry those favorites into one member's list:

```sql
INSERT INTO "Favorite" ("userId", "recipeId")
SELECT 'local-user-id', id
FROM "Recipe"
WHERE "isFavorite"
ON CONFLICT DO NOTHING;
```

## Known limits

- **No moderation tools.** An admin can edit or delete any recipe. There is no reporting, blocking or account removal screen. Deleting a `"user"` row keeps their recipes and removes the byline.
- **Sign-in attempts are rate limited** per client address, counted in the database. Recipe sharing itself has no per-member limit.
- **MCP is separate.** `/api/mcp` requires a shared Auth JWT for that exact resource with `cookbook:access`. Recipes it adds have no author.
- **Rating and the cooked count belong to the recipe**, not to each member.
