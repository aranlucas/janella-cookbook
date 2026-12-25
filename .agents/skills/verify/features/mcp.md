# MCP tools

An assistant reads and adds recipes at `/api/mcp`, with a token from shared Auth.

## Sub-features

- `list_recipes`, `get_recipe`, `add_recipe`
- No answer without a valid token
- A retry does not save twice

## How to get to it (user POV)

Add `<site>/api/mcp` to an assistant and sign in.

## Driving it with the MCP Inspector

Preconditions: Doctor passed. `tool NAME JSON` calls a tool with this run's token, and `answer FILTER` reads its answer with `jq`.

1. Without a token, and with a forged one, the server refuses: exit `3`. With the token there are three tools.

   ```sh
   answer() { jq -r ".result.content[0].text | fromjson | $1"; }
   inspect --method tools/list > /dev/null 2>&1; equal 'no token' $? 3
   inspect --header "Authorization: Bearer $(cat "$RUN/token")x" --method tools/list > /dev/null 2>&1; equal 'forged token' $? 3
   equal tools "$(inspect --header "Authorization: Bearer $(cat "$RUN/token")" --strict --method tools/list | jq -r '[.result.tools[].name] | sort | join(" ")')" 'add_recipe get_recipe list_recipes'
   ```

2. Add a soup twice with one `saveKey`. Both answers have the same id, and there is one row.

   ```sh
   T=$(date +%s); KEY=$(node -p 'crypto.randomUUID()')
   add_soup() { tool add_recipe "{\"title\":\"MCP soup $T\",\"ingredients\":[{\"quantity\":\"2\",\"unit\":\"cups\",\"name\":\"lentils$T\"}],\"instructions\":[{\"text\":\"Simmer.\"}],\"saveKey\":\"$KEY\"}" | answer .recipe.id; }
   FIRST=$(add_soup); equal 'second id' "$(add_soup)" "$FIRST"; equal 'saved rows' "$(row "select count(*), min(id) from \"Recipe\" where title = 'MCP soup $T'")" "1|$FIRST"
   ```

3. Find it and read it. The page in the browser names no cook.

   ```sh
   equal found "$(tool list_recipes "{\"query\":\"lentils$T\"}" | answer '"\(.pagination.total) \(.recipes[0].path)"')" "1 /recipe/mcp-soup-$T"
   equal read "$(tool get_recipe "{\"slug\":\"mcp-soup-$T\"}" | answer '.recipe | "\(.ingredients[0].quantity) \(.ingredients[0].unit) \(.instructions[0].text)"')" '2 cups Simmer.'
   visit "/recipe/mcp-soup-$T"; shows 'Simmer.' && shows "the kitchen's original collection"; stayed_local
   ```

4. Wrong calls are errors, exit `5`, and save nothing.

   ```sh
   tool get_recipe '{"slug":"nope"}' > /dev/null 2>&1; equal 'unknown recipe' $? 5; tool list_recipes '{"limit":500}' > /dev/null 2>&1; equal 'limit too high' $? 5; tool add_recipe '{"title":"x"}' > /dev/null 2>&1; equal 'half a recipe' $? 5
   equal 'saved rows' "$(row "select count(*) from \"Recipe\" where title = 'x'")" 0
   ```

## Gotchas

- The token is for this run's address only, and shared Auth's key is a stand-in. Real sign-in from an assistant is not covered.
