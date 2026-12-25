# Cook a recipe

Scaling, cook mode with timers, and what a cook keeps: the count, favorites and the shopping list.

## Sub-features

- Servings change the amounts, not the saved recipe
- Cook mode, a timer that outlives a reload, the way back to the step
- `I Made This`, favorites, shopping list

## How to get to it (user POV)

Open a recipe and press `Start cooking`, `Favorite`, `I Made This` or `Add to Shopping List`.

## Driving it with playwright-cli

Preconditions: Doctor passed.

1. Save a soup for 4 with a timed step, at phone size.

   ```sh
   T=$(date +%s); as_cook member; act resize 390 844; visit /recipes/new; act click "getByRole('button', { name: /Manual Write/ })"
   act fill "getByLabel('Recipe Title')" "Soup $T"; act fill "getByLabel('Servings')" '4 servings'
   fill_in 'Ingredient 1 quantity' 2; fill_in 'Ingredient 1 unit' cups; fill_in 'Ingredient 1 name' "lentils$T"; act fill "getByLabel('Step 1 text')" 'Rinse the lentils.'
   act click "getByRole('button', { name: 'Add Step' }).first()"; act fill "getByLabel('Step 2 text')" 'Simmer for 10 minutes.'; press_button 'Save recipe'; shows 'Shared by'
   ```

2. Double the servings. The amount doubles on the page and in the list; the saved one stays.

   ```sh
   act fill "getByRole('spinbutton', { name: 'Servings' })" 8; shows 'Amounts are rounded.'; press_button 'Add to Shopping List'; press_button 'Shopping list'
   equal 'on the list' "$(pw --raw eval '() => [...document.querySelectorAll("[role=dialog] li")].find((li) => li.innerText.includes("'$T'")).innerText.replace(/\s+/g, " ").trim()')" "\"4 cups lentils$T\""
   act check "getByRole('checkbox', { name: 'Check lentils$T' })"; act press Escape
   equal 'saved amount' "$(row "select quantity from \"Ingredient\" where name = 'lentils$T'")" 2
   ```

3. Cook. A timer runs on through a reload, and the page returns to its step.

   ```sh
   clock() { pw --raw eval '() => { const [, m, s] = document.querySelector("[aria-label=Timers]").innerText.match(/(\d+):(\d\d)/); return m * 60 + +s; }'; }
   act click "getByRole('button', { name: 'Start cooking' }).first()"; shows 'Rinse the lentils.'; press_button Next; act click "getByRole('button', { name: /^Start 10 min/ })"; BEFORE=$(clock); act screenshot --filename=cooking.png
   sleep 3; act reload; shows 'Simmer for 10 minutes.'; AFTER=$(clock); echo "timer: $BEFORE, then $AFTER"
   equal 'timer went on' "$([ "$AFTER" -le $((BEFORE - 3)) ] && [ "$AFTER" -gt 500 ] && echo yes)" yes
   ```

4. Finish. The count goes up by one, once.

   ```sh
   press_button Finish; press_button 'I Made This'; shows 'Added to the count'; press_button 'Back to recipe'
   equal 'count' "$(row "select \"cookCount\" from \"Recipe\" where title = 'Soup $T'")" 1
   ```

5. Keep it as a favorite. It is on Ana's page, and not on Marcus's. The shopping list is still ticked after a reload.

   ```sh
   press_button Favorite; act run-code "async page => { await page.getByRole('button', { name: 'Favorited', exact: true }).waitFor({ timeout: 15000 }); }"; visit /favorites; shows "Soup $T"
   press_button 'Shopping list'; equal 'ticked' "$(pw --raw eval '() => document.querySelector("[role=dialog] [aria-label=\"Check lentils'$T'\"]").getAttribute("aria-checked")')" '"true"'; act press Escape; stayed_local
   as_cook other-member; visit /favorites; shows 'No favorites yet'; hides "Soup $T"
   ```

## Gotchas

- The shopping list and the timers live in this browser, not in the account. `press_button 'Remove …'` or a new Launch empties them.
- The alarm after ten minutes is covered by `e2e/cook-mode.spec.ts`, which moves the clock.
