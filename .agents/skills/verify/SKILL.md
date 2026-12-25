---
name: verify
description: Verify Janella Cookbook by running the production build on a throwaway database with signed-in test cooks, then driving the pages in a browser and the /api/mcp tools with the MCP Inspector. Any request that would leave the machine fails the run. Use before shipping a change to pages, recipe saving, search, accounts or MCP tools; skip for docs-only or test-only changes.
---

# Verify Janella Cookbook

`pnpm check` covers the suites. This holds the running app open, so that you can use it as a cook and as an MCP client. No account or secret is needed: [prepare.ts](../../../e2e/verify/prepare.ts) fills a new database with one recipe and signs in the cooks Ana Tester and Marcus Tester, and [outside.ts](../../../e2e/verify/outside.ts) stands in for shared Auth's signing key.

Run everything from the repository root in one zsh or bash 5 shell. macOS's own `/bin/bash` 3.2 can lose lines of a pasted block: there, save each block to a file and `source` it. Needs Docker, `pnpm`, `jq`, `lsof` and Google Chrome.

## Launch

The run builds a copy of your working tree, without ignored files and `.env*`, in a folder of its own, with an empty home folder and none of your shell's variables. The checkout stays untouched and two runs can go side by side. The database is a container of its own, open to this machine only. Only this step uses the network: for packages and the database image.

```sh
REPO=$PWD NAME=verify.janella-cookbook URL= CHECKED= EVIDENCE=${VERIFY_EVIDENCE:-$(mktemp -d)}
RUN=$(mktemp -d) && RUN=$(cd "$RUN" && pwd -P) || RUN=
COPY=$RUN/app LOG=$EVIDENCE/server.jsonl
clean_env() { [ -n "$RUN" ] && env -i PATH="$PATH" HOME="$RUN/home" TMPDIR="${TMPDIR:-/tmp}" LANG=en_US.UTF-8 HUSKY=0 NEXT_TELEMETRY_DISABLED=1 PORTLESS_STATE_DIR="$RUN/portless" PORTLESS_HTTPS=0 PORTLESS_SYNC_HOSTS=0 PORTLESS_PORT="$PROXY_PORT" "$@" < /dev/null; }
sources() { (cd "${REPO:?}" && comm -23 <(git -c core.quotePath=false ls-files -co --exclude-standard | sort -u) <(git -c core.quotePath=false ls-files -d | sort -u) | awk '/\.env\.schema$/ || !/(^|\/)\.env[^\/]*$/'); }
checksums() { sources | (cd "${1:?}" && tr '\n' '\0' | xargs -0 shasum 2> /dev/null); }
unused_port() { node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }
proxy() { clean_env "$COPY/node_modules/.bin/portless" "$@"; }
database() { DATABASE=verify-janella-${RUN##*/}; docker run -d --name "$DATABASE" -e POSTGRES_USER=verify -e POSTGRES_PASSWORD=verify -p 127.0.0.1::5432 "$(grep -o 'pgvector/pgvector:[^"]*' "$COPY/tests/support/postgres.ts")" && for i in $(seq 60); do docker exec "$DATABASE" pg_isready -q -h 127.0.0.1 -U verify && break; sleep 1; done && DATABASE_URL=postgresql://verify:verify@$(docker port "$DATABASE" 5432/tcp)/verify; }
in_app() { (cd "${COPY:?}" && clean_env env DATABASE_URL="$DATABASE_URL" BETTER_AUTH_URL="$URL" BETTER_AUTH_SECRET=isolated-e2e-signing-secret-not-used-anywhere-else ZEROROUTER_BASE_URL=http://127.0.0.1:1/v1 "$@"); }
prepare() { in_app node --import jiti/register e2e/verify/prepare.ts "$@"; }
serve() { in_app node_modules/.bin/portless run --no-worktree --name $NAME env VERIFY_LOG="$LOG" VERIFY_JWKS="$RUN/jwks.json" NODE_OPTIONS="--import=$COPY/e2e/verify/outside.ts" node node_modules/next/dist/bin/next start --hostname 127.0.0.1; }
launch() {
  [ -n "$RUN" ] && [ -n "$EVIDENCE" ] && [ -f "$REPO/e2e/verify/prepare.ts" ] || { echo "STOP: not in the repository root, or no temporary folder"; return 1; }
  : > "$RUN/.verify-run" && mkdir -p "$EVIDENCE" "$RUN/home" "$COPY" && : > "$LOG" || return 1
  SUMS=$(checksums "$REPO"); sources | tar -C "$REPO" -cf "$RUN/copy.tar" -T - && tar -xf "$RUN/copy.tar" -C "$COPY" || return 1
  URL=http://$NAME.localhost
  clean_env npm install --silent --prefix "$RUN/cli" @playwright/cli@0.1.27 @modelcontextprotocol/inspector@2.20.0 > "$EVIDENCE/tools.log" 2>&1 & local tools=$!
  { (cd "$COPY" && clean_env pnpm install --frozen-lockfile) && database && prepare database "$URL" && in_app pnpm build; } > "$EVIDENCE/build.log" 2>&1 && wait $tools || return 1
  PROXY_PORT=$(unused_port) URL=$URL:$PROXY_PORT; prepare token "$URL" "$RUN" || return 1; serve > "$EVIDENCE/app.log" 2>&1 & local app=$!
  for i in $(seq 60); do sleep 1; curl -sf -o /dev/null "$URL/" && return 0; kill -0 $app || return 1; done; return 1
}
printf 'RUN=%q EVIDENCE=%q\n' "$RUN" "$EVIDENCE"; launch; echo "launch $?"
```

`launch 0` means that something answers; Doctor proves that it is this app. Otherwise read `build.log`, `tools.log` and `app.log` in `$EVIDENCE`, clean up and stop. After an edit: Clean up, then Launch and Doctor again.

## Helpers

```sh
raw_browser() { (cd "${EVIDENCE:?}" && clean_env "$RUN/cli/node_modules/.bin/playwright-cli" -s="${RUN##*/}" "$@"); }
pw() { [ -n "$CHECKED" ] || { echo "STOP: Doctor has not passed" >&2; return 1; }; raw_browser "$@"; }
act() { local out; out=$(pw --raw "$@" 2>&1) || { echo "FAILED: $*"; echo "$out" | head -8; return 1; }; }
on_page() { act run-code "async page => { await page.getByText($(jq -n --arg t "$2" '$t')).filter({ visible: true }).first().waitFor({ state: '$1', timeout: 15000 }); }"; }
shows() { on_page visible "$1" && echo "shows: $1"; }
hides() { on_page hidden "$1" && echo "does not show: $1"; }
equal() { [ "$2" = "$3" ] && echo "$1: $2" || { echo "FAILED: $1 is '$2', not '$3'"; return 1; }; }
press_button() { act click "getByRole('button', { name: '$1', exact: true })"; }
fill_in() { act fill "getByLabel('$1', { exact: true })" "$2"; }
visit() { act goto "$URL$1"; }
as_cook() { act state-load "$COPY/playwright/.cache/$1.json"; }
as_visitor() { act cookie-clear; }
address() { equal 'page address' "$(pw --raw eval '() => location.pathname + location.search')" "\"$1\""; }
row() { [ -n "$CHECKED" ] || { echo "STOP: Doctor has not passed"; return 1; }; docker exec "$DATABASE" psql -U verify -d verify -Atc "$1" 2>&1; }
answer_to() { [ -n "$CHECKED" ] || { echo "STOP: Doctor has not passed"; return 1; }; curl -s -o /dev/null -w '%{http_code}' "$@"; }
inspect() { [ -n "$CHECKED" ] || { echo "STOP: Doctor has not passed"; return 1; }; clean_env "$RUN/cli/node_modules/.bin/mcp-inspector" --cli --server-url "$URL/api/mcp" --stored-auth-only --format json "$@"; }
tool() { inspect --header "Authorization: Bearer $(cat "$RUN/token")" --method tools/call --tool-name "$1" --tool-args-json "$2"; }
stayed_local() {
  local seen; seen=$(pw --raw requests --static | grep -oE '(https?|wss?)://[^ ]+')
  [ -n "$seen" ] && equal "browser requests to other hosts" "$(echo "$seen" | grep -vF "$URL/")" "" && equal "server requests to other hosts" "$(jq -r 'select(.event == "outside") | .to' "$LOG" 2>&1)" "" &&
    equal "console errors" "$(pw --raw console error | grep '^\[ERROR\]')" ""
}
```

Any `FAILED:` line is a finding. `stayed_local` covers the page since it was last loaded and the server since Launch.

## Doctor

```sh
checks() {
  local pid port server build saved
  proxy doctor > "$EVIDENCE/portless.txt" && echo "proxy is ours" &&
    pid=$(proxy list --json | jq -er --arg h "$NAME.localhost" '.routes[] | select(.hostname == $h) | .pid') && port=$(proxy list --json | jq -er --arg h "$NAME.localhost" '.routes[] | select(.hostname == $h) | .port') &&
    ps -ww -o command= -p "$pid" | grep -qF "$RUN/" && echo "route is ours" &&
    server=$(lsof -nP -t -iTCP:"$port" -sTCP:LISTEN) && [ "$(lsof -nP -a -p "$server" -iTCP -sTCP:LISTEN -Fn | grep '^n')" = "n127.0.0.1:$port" ] && echo "server listens on 127.0.0.1 only" &&
    [ "$(jq -r --arg p "$server" 'select(.event == "armed" and (.pid | tostring) == $p) | .event' "$LOG")" = armed ] && echo "server cannot leave the machine" &&
    build=_next/static/$(cat "$COPY/.next/BUILD_ID")/_buildManifest.js && curl -sf "$URL/$build" | cmp - "$COPY/.next/${build#_next/}" && echo "server has this build" &&
    [ -n "$SUMS" ] && [ "$SUMS" = "$(checksums "$REPO")" ] && [ "$SUMS" = "$(checksums "$COPY")" ] && echo "build is current" &&
    [ "$(docker port "$DATABASE" | grep -c .)" = 1 ] && docker port "$DATABASE" | grep -q '^5432/tcp -> 127\.0\.0\.1:' && echo "database is open to this machine only" &&
    saved=$(docker exec "$DATABASE" psql -U verify -d verify -Atc "select id from \"Recipe\" where slug = 'pantry-tomato-sauce'") && [ -n "$saved" ] && [ "$(curl -sf "$URL/api/recipes/pantry-tomato-sauce" | jq -r .data.id)" = "$saved" ] && echo "app reads this database" &&
    printf '{"browser":{"isolated":true,"launchOptions":{"args":["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE *.localhost"]}}}' > "$RUN/browser.json" &&
    raw_browser open --config="$RUN/browser.json" "$URL/" > /dev/null && raw_browser state-load "$COPY/playwright/.cache/member.json" > /dev/null && raw_browser goto "$URL/account" > /dev/null && [ "$(raw_browser --raw eval '() => [location.pathname, document.body.innerText.includes("Ana Tester") || [...document.querySelectorAll("input")].some((i) => i.value === "Ana Tester")].join(" ")')" = '"/account true"' ] && echo "browser is signed in as Ana" &&
    [ "$(raw_browser --raw eval '() => fetch("http://192.0.2.1/", { signal: AbortSignal.timeout(5000) }).catch((error) => error.name + ": " + error.message)')" = '"TypeError: Failed to fetch"' ] && echo "browser cannot leave the machine"
}
doctor() { CHECKED=; checks > "$EVIDENCE/doctor.txt" 2>&1 && CHECKED=1; cat "$EVIDENCE/doctor.txt"; [ -n "$CHECKED" ] || { echo "STOP: Doctor failed after the last line above"; return 1; }; }
doctor
```

Expect ten lines. The checks stop at the first that fails, and every later step refuses to run until all have passed.

## Drive

[features/README.md](features/README.md) lists each feature. Run the files your change touches, or all five for a change to shared code, dependencies or the build.

## Evidence

Everything goes in `$EVIDENCE`, outside the repository: screenshots, logs, and `server.jsonl` with every refused connection. Open every screenshot.

## Clean up

In a new shell, paste the `RUN=… EVIDENCE=…` line that Launch printed first.

```sh
ours() {
  { ps -axww -o pid=,ppid=,command=; echo "== folders"; lsof -a -u "$(id -u)" -d cwd -Fpn 2> /dev/null; } | RUN=${RUN:?} ME=$$ awk '
    /^== folders$/ { folders = 1; next }
    !folders { pid = $1; parent[pid] = $2; sub(/^ *[0-9]+ +[0-9]+ /, ""); command[pid] = $0; if (index($0, ENVIRON["RUN"] "/")) hit[pid] = 1; next }
    /^p/ { pid = substr($0, 2) }
    /^n/ && index(substr($0, 2) "/", ENVIRON["RUN"] "/") == 1 { hit[pid] = 1 }
    END { me = ENVIRON["ME"]; for (pid in hit) mine[pid] = command[pid] != command[me]; for (p = me; p > 1; p = parent[p]) mine[p] = 0; for (pid in mine) if (mine[pid]) print pid }'
}
clean_up() {
  [ -n "$RUN" ] && [ -f "$RUN/.verify-run" ] || { echo "STOP: RUN is not the folder of a run"; return 1; }
  ours | xargs kill 2> /dev/null; for i in $(seq 20); do [ -z "$(ours)" ] && break; sleep 0.5; done
  ours | xargs kill -9 2> /dev/null; sleep 0.5; [ -z "$(ours)" ] && echo "all processes stopped" || { echo "STILL RUNNING:" $(ours); return 1; }
  local name=verify-janella-${RUN##*/}; docker rm -fv "$name" > /dev/null 2>&1; [ -z "$(docker ps -aq --filter "name=^/$name\$" 2>&1)" ] && echo "database removed" || { echo "STILL THERE: container $name"; return 1; }
  rm -rf "${RUN:?}" && CHECKED= && echo "run folder removed"
  ls "$EVIDENCE"; echo "evidence: $EVIDENCE"; git --no-pager status --short
}
clean_up
```

`ours` finds processes by the run folder's unique name, in their command or as their working folder, so it also works after a crash or Ctrl-C. Keep `$EVIDENCE`. The checkout must show only your own changes.

## Report

Give each step you ran, the line that proves it, the screenshot paths and the evidence path. Say that shared Auth was a stand-in and AI was off. Not covered: AI import, chat, nutrition and semantic search, which need a ZeroRouter key, imports from real websites, and the deployed site. Never call `add_recipe` on the deployed site: it publishes a recipe.
