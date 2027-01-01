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
REPO=$PWD NAME=verify.janella-cookbook URL= CHECKED= PROXY_PORT= EVIDENCE=${VERIFY_EVIDENCE:-$(mktemp -d)} || EVIDENCE=
[ -n "$EVIDENCE" ] && mkdir -p "$EVIDENCE" && EVIDENCE=$(cd "$EVIDENCE" && pwd -P) || EVIDENCE=
[ -n "$EVIDENCE" ] && RUN=$(mktemp -d "${TMPDIR:-/tmp}/janella-cookbook.XXXXXXXXXX") && [ -n "$RUN" ] && RUN=$(cd "$RUN" && pwd -P) || RUN=
COPY=$RUN/app LOG=$EVIDENCE/server.jsonl
clean_env() { [ -n "$RUN" ] && env -i PATH="$PATH" HOME="$RUN/home" TMPDIR="${TMPDIR:-/tmp}" LANG=en_US.UTF-8 HUSKY=0 NEXT_TELEMETRY_DISABLED=1 PORTLESS_STATE_DIR="$RUN/portless" PORTLESS_HTTPS=0 PORTLESS_SYNC_HOSTS=0 PORTLESS_PORT="$PROXY_PORT" "$@" < /dev/null; }
sources() { (cd "${REPO:?}" && comm -23 <(git -c core.quotePath=false ls-files -co --exclude-standard | sort -u) <(git -c core.quotePath=false ls-files -d | sort -u) | awk '/\.env\.schema$/ || !/(^|\/)\.env[^\/]*$/'); }
checksums() { sources | grep -vxF .claude/skills/verify | (cd "${1:?}" && tr '\n' '\0' | xargs -0 shasum 2> /dev/null); }
unused_port() { node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }
proxy() { clean_env "$COPY/node_modules/.bin/portless" "$@"; }
database() { local addr; DATABASE=verify-janella-${RUN##*/}; docker run -d --label "verify.run=$RUN" --name "$DATABASE" -e POSTGRES_USER=verify -e POSTGRES_PASSWORD=verify -p 127.0.0.1::5432 "$(grep -o 'pgvector/pgvector:[^"]*' "$COPY/tests/support/postgres.ts")" && for i in $(seq 60); do docker exec "$DATABASE" pg_isready -q -h 127.0.0.1 -U verify && break; sleep 1; done && addr=$(docker port "$DATABASE" 5432/tcp) && [ -n "$addr" ] && DATABASE_URL=postgresql://verify:verify@$addr/verify; }
in_app() { (cd "${COPY:?}" && clean_env env DATABASE_URL="$DATABASE_URL" BETTER_AUTH_URL="$URL" BETTER_AUTH_SECRET=isolated-e2e-signing-secret-not-used-anywhere-else ZEROROUTER_BASE_URL=http://127.0.0.1:1/v1 "$@"); }
prepare() { in_app node --import jiti/register e2e/verify/prepare.ts "$@"; }
serve() { in_app node_modules/.bin/portless run --no-worktree --name "$NAME" env VERIFY_LOG="$LOG" VERIFY_JWKS="$RUN/jwks.json" NODE_OPTIONS="--import=$COPY/e2e/verify/outside.ts" node node_modules/next/dist/bin/next start --hostname 127.0.0.1; }
launch() {
  [ -n "$RUN" ] && [ -n "$EVIDENCE" ] && [ -f "$REPO/e2e/verify/prepare.ts" ] || { echo "STOP: not in the repository root, or no temporary folder"; return 1; }
  case "$RUN" in /*/janella-cookbook.??????????) ;; *) return 1;; esac
  [ "$COPY" = "$RUN/app" ] && [ "$LOG" = "$EVIDENCE/server.jsonl" ] || return 1
  case "$EVIDENCE/" in "$RUN/"*|"$REPO/"*) return 1;; esac
  (set -C; printf '%s\n' "$RUN" "$EVIDENCE" > "$RUN/.verify-run") && mkdir -p "$RUN/home" "$COPY" && : > "$LOG" || return 1
  SUMS=$(checksums "$REPO") && sources | tar -C "$REPO" -cf "$RUN/copy.tar" -T - && tar -xf "$RUN/copy.tar" -C "$COPY" || return 1
  URL=http://$NAME.localhost
  (cd "$RUN" && clean_env npm install --silent --prefix "$RUN/cli" @playwright/cli@0.1.27 @modelcontextprotocol/inspector@2.20.0) > "$EVIDENCE/tools.log" 2>&1 & local tools=$!
  { (cd "$COPY" && clean_env pnpm install --frozen-lockfile) && database && prepare database "$URL" && in_app pnpm build; } > "$EVIDENCE/build.log" 2>&1 && wait "$tools" || return 1
  PROXY_PORT=$(unused_port) && [ -n "$PROXY_PORT" ] || return 1; URL=$URL:$PROXY_PORT; prepare token "$URL" "$RUN" || return 1; serve > "$EVIDENCE/app.log" 2>&1 & local app=$!
  for i in $(seq 60); do sleep 1; curl -m 10 -sf -o /dev/null "$URL/" && return 0; kill -0 "$app" || return 1; done; return 1
}
printf 'RUN=%q EVIDENCE=%q\n' "$RUN" "$EVIDENCE"; launch && echo "launch 0" || { echo "launch failed"; false; }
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
checks() (
  local pid port server build saved
  set -o pipefail
  proxy doctor > "$EVIDENCE/portless.txt" && grep -qF "PID file points to the responding proxy" "$EVIDENCE/portless.txt" && echo "proxy is ours" &&
    pid=$(proxy list --json | jq -er --arg h "$NAME.localhost" '.routes[] | select(.hostname == $h) | .pid') && port=$(proxy list --json | jq -er --arg h "$NAME.localhost" '.routes[] | select(.hostname == $h) | .port') &&
    ps -ww -o command= -p "$pid" | grep -F "$RUN/" > /dev/null && echo "route is ours" &&
    server=$(lsof -nP -t -iTCP:"$port" -sTCP:LISTEN) && [ "$(lsof -nP -a -p "$server" -iTCP -sTCP:LISTEN -Fn | grep '^n')" = "n127.0.0.1:$port" ] && echo "server listens on 127.0.0.1 only" &&
    [ "$(jq -r --arg p "$server" 'select(.event == "armed" and (.pid | tostring) == $p) | .event' "$LOG")" = armed ] && echo "server cannot leave the machine" &&
    build=_next/static/$(cat "$COPY/.next/BUILD_ID")/_buildManifest.js && curl -m 10 -sf "$URL/$build" | cmp - "$COPY/.next/${build#_next/}" && echo "server has this build" &&
    [ -n "$SUMS" ] && [ "$SUMS" = "$(checksums "$REPO")" ] && [ "$SUMS" = "$(checksums "$COPY")" ] && echo "build is current" &&
    [ "$(docker port "$DATABASE" | grep -c .)" = 1 ] && docker port "$DATABASE" | grep -q '^5432/tcp -> 127\.0\.0\.1:' && echo "database is open to this machine only" &&
    saved=$(docker exec "$DATABASE" psql -U verify -d verify -Atc "select id from \"Recipe\" where slug = 'pantry-tomato-sauce'") && [ -n "$saved" ] && [ "$(curl -m 10 -sf "$URL/api/recipes/pantry-tomato-sauce" | jq -r .data.id)" = "$saved" ] && echo "app reads this database" &&
    printf '{"browser":{"isolated":true,"launchOptions":{"args":["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE *.localhost"]}}}' > "$RUN/browser.json" &&
    raw_browser open --config="$RUN/browser.json" "$URL/" > /dev/null && raw_browser state-load "$COPY/playwright/.cache/member.json" > /dev/null && raw_browser goto "$URL/account" > /dev/null && [ "$(raw_browser --raw eval '() => [location.pathname, document.body.innerText.includes("Ana Tester") || [...document.querySelectorAll("input")].some((i) => i.value === "Ana Tester")].join(" ")')" = '"/account true"' ] && echo "browser is signed in as Ana" &&
    [ "$(raw_browser --raw eval '() => fetch("http://192.0.2.1/", { signal: AbortSignal.timeout(5000) }).catch((error) => error.name + ": " + error.message)')" = '"TypeError: Failed to fetch"' ] && echo "browser cannot leave the machine"
)
doctor() {
  CHECKED=
  case "$RUN" in /*/janella-cookbook.??????????) ;; *) return 1;; esac
  [ -n "$EVIDENCE" ] && [ "$RUN" = "$(cd "$RUN" && pwd -P)" ] &&
    [ -f "$RUN/.verify-run" ] && [ "$EVIDENCE" = "$(cd "$EVIDENCE" && pwd -P)" ] && [ ! -L "$RUN/.verify-run" ] &&
    printf '%s\n' "$RUN" "$EVIDENCE" | cmp -s - "$RUN/.verify-run" &&
    [ "$COPY" = "$RUN/app" ] && [ "$LOG" = "$EVIDENCE/server.jsonl" ] && [ -n "$PROXY_PORT" ] || return 1
  local label
  [ "$DATABASE" = "verify-janella-${RUN##*/}" ] && label=$(docker inspect -f '{{index .Config.Labels "verify.run"}}' "$DATABASE") && [ "$label" = "$RUN" ] || return 1
  checks > "$EVIDENCE/doctor.txt" 2>&1 && CHECKED=1; cat "$EVIDENCE/doctor.txt"; [ -n "$CHECKED" ] || { echo "STOP: Doctor failed after the last line above"; return 1; }; }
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
owned_db() {
  local identity rows name="verify-janella-${RUN##*/}"
  rows=$(docker ps -a --no-trunc --filter "name=^/$name\$" --format 'table {{.ID}}') || return 1
  DB_ID=
  [ "$rows" = "CONTAINER ID" ] && return 0
  DB_ID=$(printf '%s\n' "$rows" | awk 'NR==1 && $0=="CONTAINER ID"{ok=1} END{if(ok && NR==2 && length==64 && /^[0-9a-f]+$/) print; else exit 1}') &&
    identity=$(docker inspect -f '{{.Name}} {{index .Config.Labels "verify.run"}}' "$DB_ID") && [ "$identity" = "/$name $RUN" ]
}
ours() (
  set -o pipefail
  { ps -axww -o pid=,stat=,lstart=,command= && echo "== folders" && lsof -a -u "$(id -u)" -d cwd -Fpcn; } |
    RUN="$RUN" ME=$$ awk '
    BEGIN { root=ENVIRON["RUN"] "/"; me=ENVIRON["ME"] }
    /^== folders$/ { folders=1; next }
    !folders && $1~/^[0-9]+$/ && NF>=8 {
      pid=$1; stopped[pid]=($2~/T/); sawps+=($8=="ps"); sub(/^ *[0-9]+ +[^ ]+ +/,""); stamp[pid]=$0
      if ($6 ~ /(^|\/)node$/ && (index($7,root "cli/node_modules/")==1 || index($7,root "app/node_modules/")==1)) hit[pid]=1
      if (index($0,"--user-data-dir=" root) && index($0,"Chrome")) hit[pid]=1
      next
    }
    /^p[0-9]+$/ { pid=substr($0,2) }
    /^clsof$/ { sawlsof=1 }
    /^n\// { cwd[pid]=1; if (index(substr($0,2) "/",root)==1) hit[pid]=1 }
    END {
      if (!sawps || !sawlsof || !(me in stamp && me in cwd) || me in hit) exit 1
      for (p in hit) if (!(p in stamp && p in cwd)) exit 1
      for (p in hit) print stopped[p], p, stamp[p]
    }'
)
clean_up() {
  local rows row pid stamp now i sig stopped DB_ID
  CHECKED=
  case "$RUN" in /*/janella-cookbook.??????????) ;; *) return 1;; esac
  [ -n "$EVIDENCE" ] && [ "$RUN" = "$(cd "$RUN" && pwd -P)" ] &&
    [ -f "$RUN/.verify-run" ] && [ "$EVIDENCE" = "$(cd "$EVIDENCE" && pwd -P)" ] && [ ! -L "$RUN/.verify-run" ] &&
    printf '%s\n' "$RUN" "$EVIDENCE" | cmp -s - "$RUN/.verify-run" || return 1
  owned_db || return 1
  for i in {1..22}; do
    rows=$(ours) || return 1
    [ -n "$rows" ] || break
    sig=TERM; [ "$i" -le 20 ] || sig=KILL
    if [ "$i" = 1 ] || [ "$i" = 21 ]; then
      set --
      # Keep trailing spaces in the process title for the exact identity check.
      while IFS= read -r row; do
        stopped=${row%% *}; row=${row#* }
        pid=${row%% *}; stamp=${row#* }
        now=$(ps -ww -p "$pid" -o lstart=,command=) && [ "$now" = "$stamp" ] || return 1
        [ "$stopped" = 0 ] || sig=KILL
        set -- "$@" "$pid"
      done <<< "$rows"
      kill -"$sig" "$@" || return 1
    fi
    sleep 0.5 || return 1
  done
  [ -z "$rows" ] || return 1
  if [ -n "$DB_ID" ]; then docker rm -fv "$DB_ID" || return 1; fi
  owned_db && [ -z "$DB_ID" ] || return 1
  rm -rf "${RUN:?}" && [ ! -e "$RUN" ] && [ -d "$EVIDENCE" ] &&
    echo "all processes stopped, run folder removed" && ls "$EVIDENCE" && echo "evidence: $EVIDENCE" && git --no-pager status --short
}
clean_up
```

`ours` finds processes by the run folder's unique name, in their command or as their working folder, so it also works after a crash, Ctrl-C or Ctrl-Z. On inspection failure, keep both folders and retry Clean up. Keep `$EVIDENCE`. The checkout must show only your own changes.

## Report

Give each step you ran, the line that proves it, the screenshot paths and the evidence path. Say that shared Auth was a stand-in and AI was off. Not covered: AI import, chat, nutrition and semantic search, which need a ZeroRouter key, imports from real websites, and the deployed site. Never call `add_recipe` on the deployed site: it publishes a recipe.
