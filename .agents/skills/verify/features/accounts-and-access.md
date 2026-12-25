# Accounts and access

Everyone may read. Only a signed-in cook may add, and only the author may change a recipe.

## Sub-features

- Visitors are sent to sign in and back
- Another cook cannot change a recipe
- The routes that cost money or show private lists refuse visitors
- The cook's name on their recipes, and sign out

## How to get to it (user POV)

Open a recipe of someone else, or a page of your own while signed out. The round button in the header is the account menu.

## Driving it with playwright-cli

Preconditions: Doctor passed.

1. Ana saves a recipe and has the two buttons for it.

   ```sh
   buttons() { pw --raw eval '() => [...document.querySelectorAll("main button")].filter((b) => /^(Edit|Delete) recipe$/.test(b.innerText.trim())).length'; }
   T=$(date +%s); as_cook member; visit /recipes/new; act click "getByRole('button', { name: /Manual Write/ })"; act fill "getByLabel('Recipe Title')" "Mine $T"
   fill_in 'Ingredient 1 name' salt; act fill "getByLabel('Step 1 text')" 'Stir.'; press_button 'Save recipe'; shows 'Shared by'; equal 'edit and delete' "$(buttons)" 2
   ```

2. Marcus reads it without them, and its edit page refuses.

   ```sh
   as_cook other-member; visit "/recipe/mine-$T"; shows 'Stir.'; equal 'edit and delete' "$(buttons)" 0
   visit "/recipe/mine-$T/edit"; shows 'This recipe is not yours to edit'; hides 'Recipe Title'; stayed_local
   ```

3. A visitor reads it, and is sent to sign in for the rest, with the way back in the address.

   ```sh
   as_visitor; visit "/recipe/mine-$T"; shows 'Stir.'; equal 'edit and delete' "$(buttons)" 0; press_button Favorite; shows 'Sign in to keep your own favorites.'
   visit "/recipe/mine-$T/edit"; address "/sign-in?next=%2Frecipe%2Fmine-$T%2Fedit"; visit /recipes/new; address '/sign-in?next=%2Frecipes%2Fnew'; visit /account; address '/sign-in?next=%2Faccount'
   ```

4. The routes refuse a visitor too, before any model call.

   ```sh
   for r in chat nutrition; do equal "$r" "$(answer_to -X POST -H 'content-type: application/json' -d '{}' "$URL/api/$r")" 401; done
   equal favorites "$(answer_to "$URL/api/recipes?favorite=true")" 401; equal 'the library' "$(answer_to "$URL/api/recipes")" 200
   ```

5. Ana changes her name. Her recipe shows it. Then put it back, and sign out.

   ```sh
   as_cook member; visit /account; fill_in Name "Ana $T"; press_button 'Save name'; shows 'Name saved'; visit "/recipe/mine-$T"; shows "Ana $T"
   visit /account; fill_in Name 'Ana Tester'; press_button 'Save name'; shows 'Name saved'
   as_cook signout; visit /account; press_button 'Sign out'; act run-code "async page => { await page.waitForURL((url) => url.pathname !== '/account'); }"; visit /account; address '/sign-in?next=%2Faccount'
   ```

## Gotchas

- Real sign-in goes to shared Auth, another host, so it cannot run here. `tests/shared-auth.test.ts` covers it.
- Signing out ends the stored session of Signout Tester. A second run in the same Launch fails at the last `as_cook signout`.
