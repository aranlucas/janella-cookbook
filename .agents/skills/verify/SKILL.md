---
name: verify
description: Verify Janella Cookbook by running the app on a throwaway database with signed-in test cooks, then driving the web pages with Playwright CLI and the /api/mcp tools with the MCP Inspector CLI. Use before shipping a change to pages, recipe saving, search, accounts or MCP tools; skip for docs-only or test-only changes.
---

# Verify Janella Cookbook

`pnpm check` covers the suites. This holds the running app open so you can use it as a cook and as an MCP client. No `.env` or account is needed: `e2e/verify/serve.ts` starts pgvector in Docker with one recipe, signs in the cooks Ana Tester and Marcus Tester, and stands in for shared Auth's signing key. Run everything from the repository root in one shell.

## Launch

Needs Docker, and port 3210 free.

```sh
pnpm install --frozen-lockfile
OUT=$(mktemp -d)
PORT=3210 node --import jiti/register e2e/verify/serve.ts $OUT/token > $OUT/server.log 2>&1 & SERVER=$!
curl -s --retry 60 --retry-delay 2 --retry-connrefused -o /dev/null -w '%{http_code}\n' http://localhost:3210/
web() { npx -y @playwright/cli@latest -s=janella "$@"; }
inspect() { npx -y @modelcontextprotocol/inspector@2.20.0 --cli --server-url http://localhost:3210/api/mcp --stored-auth-only --format json "$@"; }
call() { inspect --header "Authorization: Bearer $(cat $OUT/token)" --method tools/call --tool-name "$1" --tool-args-json "$2"; }
```

Ready when curl prints `200`. Use `localhost`, not `127.0.0.1`: the sessions and the token are bound to it. It is `next dev`, so a build-only problem needs `pnpm test:e2e`, which tests a production build.

## Drive the pages

Save a recipe as Ana:

```sh
web open http://localhost:3210/
web state-load playwright/.cache/member.json
web goto http://localhost:3210/recipes/new
web click "getByRole('button', { name: /Manual Write/ })"
web click "getByRole('button', { name: 'Save recipe', exact: true })"
web snapshot | grep -E 'is required'
web fill "getByLabel('Recipe Title')" 'Verify <b>pie</b> & "quotes"'
web fill "getByLabel('Ingredient 1 name', { exact: true })" cardamom
web fill "getByLabel('Step 1 text')" 'Toast gently.'
web click "getByRole('button', { name: 'Save recipe', exact: true })"
web screenshot --filename=$OUT/recipe.png
web console error
```

The empty save shows three `is required` messages. The real save lands on `/recipe/verify-...` with the title shown literally, `Shared by Ana Tester`, and edit and delete buttons. Read the screenshot.

Then open the page you changed, and try to break it:

- As Marcus (`web state-load playwright/.cache/other-member.json`), Ana's `/recipe/<slug>/edit` says `This recipe is not yours to edit`, and the recipe page has no edit or delete button.
- Signed out (`web cookie-clear`), `/recipes/new` redirects to `/sign-in?next=%2Frecipes%2Fnew`, and `/?q=cardamom` still finds the recipe.
- `curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'content-type: application/json' -d '{}' http://localhost:3210/api/chat` prints `401`.
- Repeat a changed layout at `web resize 390 844`.

## Drive the MCP endpoint

1. `inspect --method tools/list` exits **3** without a token. With `--header "Authorization: Bearer $(cat $OUT/token)" --strict` it exits **0** and lists three tools.
2. Save with a retry key, twice: `call add_recipe '{"title":"Verify soup","ingredients":[{"quantity":"2","unit":"cups","name":"lentils"}],"instructions":[{"text":"Simmer."}],"saveKey":"7d0c3f0e-3c39-4b61-9d2d-0a4c7f4f9f10"}'`. Both return the same `id`, and `call list_recipes '{"query":"lentils"}'` reports `"total":1`.
3. `/recipe/verify-soup` shows it in the browser, credited to `the kitchen's original collection`, because MCP saves have no author.
4. `call get_recipe '{"slug":"nope"}'`, `call list_recipes '{"limit":500}'` and `call add_recipe '{"title":"x"}'` exit **5**.

ZeroRouter is off, so AI import, chat, nutrition and semantic search cannot be driven here; they need the user's key. `add_recipe` against the deployed site publishes a public recipe: ask first.

## Clean up

```sh
web close; kill $SERVER; wait $SERVER; rm -rf $OUT .playwright-cli playwright/.cache
```

Stopping the server also removes its database container. `next dev` may append a `nextjs-agent-upgrade` block to `AGENTS.md`; remove it before committing.

## Report

Give each command or page, what it showed, and the exit codes. Attach or describe the screenshot. If launch failed, quote `$OUT/server.log`. State that shared Auth was faked and AI was off.
