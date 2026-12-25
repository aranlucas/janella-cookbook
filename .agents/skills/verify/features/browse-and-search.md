# Browse and search

Anyone can look through the library, by category, order or words, on a phone or a desktop.

## Sub-features

- The home page and its order
- Categories
- Search on the home page and on `/search`
- Phone and desktop layout

## How to get to it (user POV)

The home page lists every recipe. `Categories` and the search button are in the header.

## Driving it with playwright-cli

Preconditions: Doctor passed.

1. Make three recipes as Ana, so that there is something to tell apart. One title starts with an emoji.

   ```sh
   T=$(date +%s); as_cook member
   for r in "Apple ${T}:anise$T" "Zucchini ${T}:zaatar$T" "🥒 Cucumber:cumin$((T + 7))"; do
     visit /recipes/new; act click "getByRole('button', { name: /Manual Write/ })"; act fill "getByLabel('Recipe Title')" "${r%%:*}"
     fill_in 'Ingredient 1 name' "${r#*:}"; act fill "getByLabel('Step 1 text')" 'Mix.'; press_button 'Save recipe'; shows 'Shared by'
   done
   ```

2. As a visitor, search by ingredient, on both pages. Only the matching recipe shows. Without a picture it shows its first letter or emoji.

   ```sh
   titles() { pw --raw eval '() => [...document.querySelectorAll("main a[href^=\"/recipe/\"] :is(h2, h3)")].map((h) => h.innerText).join(", ")'; }
   as_visitor; visit /; act fill "getByRole('searchbox', { name: 'Search within collection...' })" "zaatar$T"; act press Enter
   shows '1 recipe' && address "/?q=zaatar$T" && equal 'found' "$(titles)" "\"Zucchini $T\""
   visit "/search?q=anise$T"; shows 'Showing results for' && equal 'found' "$(titles)" "\"Apple $T\""
   visit "/?q=cumin$((T + 7))"; shows '1 recipe' && equal 'its tile' "$(pw --raw eval '() => document.querySelector("main a[href^=\"/recipe/\"] span[aria-hidden]").innerText')" '"🥒"'
   visit "/?q=nothing$T"; shows 'No recipes found'; stayed_local
   ```

3. Sort by title. The default order starts with the newest.

   ```sh
   visit "/?q=$T"; shows '2 recipes' && equal 'newest first' "$(titles)" "\"Zucchini $T, Apple $T\""
   act click "getByRole('navigation', { name: 'Sort recipes' }).getByRole('link', { name: 'A-Z' })" && act run-code "async page => { await page.waitForURL(/sort=title/); }" && act reload; equal 'by title' "$(titles)" "\"Apple $T, Zucchini $T\""
   ```

4. Pick a category. It lists the recipe that has it, and not the others.

   ```sh
   visit /categories; act click "getByRole('main').getByRole('link', { name: /Sauce/ })"; shows 'Sauce Recipes' && shows 'Pantry tomato sauce' && hides "Zucchini $T"; address '/?category=sauce'
   ```

5. See every page at both widths. None is wider than the window. Open the pictures.

   ```sh
   as_cook member
   for p in / /categories "/search?q=anise$T" /recipe/pantry-tomato-sauce /recipes/new /favorites /account /chat /about /recipe/nope; do
     for w in 390 1280; do act resize $w 844; visit "$p"; equal "$p at $w" "$(pw --raw eval '() => document.documentElement.scrollWidth')" $w; act screenshot --full-page --filename="page$(echo "$p" | tr -c 'a-z\n' -)-$w.png"; done
   done
   ```

## Gotchas

- An emoji sorts before the letters in a search and after them in the full list, so step 3 leaves it out.
- Semantic search needs a key and is off, so `/search` matches words only.
- `/recipe/nope` is there for the 404 page. Its console error is expected, so this step has no `stayed_local`.
