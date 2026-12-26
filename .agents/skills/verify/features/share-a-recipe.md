# Share a recipe

A signed-in cook writes a recipe, gets a page for it, and is the only one who can change or delete it.

## Sub-features

- Required fields
- The address made from the title, and the title shown as text
- Editing and deleting
- Links that point into a private network are refused

## How to get to it (user POV)

`Share a recipe` in the header, then `Manual`. Edit and delete are icons on the cook's own recipe.

## Driving it with playwright-cli

Preconditions: Doctor passed.

1. Save an empty form. It names what is missing and stays.

   ```sh
   as_cook member; visit /recipes/new; act click "getByRole('button', { name: /Manual Write/ })"; press_button 'Save recipe'
   shows 'Recipe title is required'; address /recipes/new
   ```

2. Fill it in with markup in the title. The page shows the title as text, and the address leaves the markup out.

   ```sh
   T=$(date +%s); act fill "getByLabel('Recipe Title')" "Verify <b>pie</b> & \"quotes\" $T"
   fill_in 'Ingredient 1 name' "cardamom$T"; act fill "getByLabel('Step 1 text')" 'Toast gently.'
   fill_in 'Tags (comma-separated)' '豆腐, 寿司'; press_button 'Save recipe'
   shows 'Shared by' && shows "Verify <b>pie</b> & \"quotes\" $T" && address "/recipe/verify-pie-and-quotes-$T"
   equal 'saved rows' "$(row "select count(*), min(u.name) from \"Recipe\" r join \"user\" u on u.id = r.\"createdById\" where slug = 'verify-pie-and-quotes-$T'")" '1|Ana Tester'
   shows '豆腐' && shows '寿司'
   act screenshot --filename=recipe.png; stayed_local
   ```

3. Edit it. Both tags survive the edit. Follow one tag to find the recipe, then return.

   ```sh
   press_button 'Edit recipe' && shows 'Edit Recipe' && act fill "getByLabel('Step 1 text')" 'Toast until golden.' && press_button 'Update Recipe'
   shows 'Toast until golden.' && hides 'Toast gently.' && address "/recipe/verify-pie-and-quotes-$T"
   equal 'saved step' "$(row "select i.text from \"Instruction\" i join \"Recipe\" r on r.id = i.\"recipeId\" where slug = 'verify-pie-and-quotes-$T'")" 'Toast until golden.'
   shows '豆腐' && act click "getByRole('link', { name: '寿司', exact: true })" && shows '1 recipe' && shows "Verify <b>pie</b> & \"quotes\" $T"
   visit "/recipe/verify-pie-and-quotes-$T"
   ```

4. Delete it. The row is gone, and so is the page.

   ```sh
   press_button 'Delete recipe' && shows 'Delete Recipe?' && act click "getByRole('dialog').getByRole('button', { name: /^Delete/ })" && shows 'Recipe deleted'
   equal 'saved rows' "$(row "select count(*) from \"Recipe\" where slug = 'verify-pie-and-quotes-$T'")" 0
   equal 'its page' "$(answer_to "$URL/recipe/verify-pie-and-quotes-$T")" 404
   ```

5. Import from a link into this machine. The app refuses it, and keeps the link for a correction.

   ```sh
   visit /recipes/new; act fill "getByLabel('Recipe link')" http://127.0.0.1/; press_button 'Review recipe'
   shows 'Recipe links must point to a public website.'; stayed_local
   ```

## Gotchas

- A changed title gives a changed address. The old one is then a 404.
- After a save, `app.log` says that the background embedding failed. AI is off here.
