# Roadmap

## Now

- **Ask about my recipes:** the AI assistant can search and open saved recipes, not just give generic cooking advice.
- **What can I make?** Enter what's in the fridge and see saved recipes ranked by fewest missing ingredients, in the app and through MCP `list_recipes`.

## Next

- **Plan the week:** pick recipes for the week and get one combined shopping list with merged quantities.
- **A shopping list that sticks:** the list is saved on the server, so it survives closing the tab and opens on your phone at the store.
- **Notes from each cook:** "I made this" asks what you changed and keeps it in the recipe's cooking history, under the member who cooked it. The count is one shared tally today.
- **Keeping the library tidy:** let a member report a recipe, and give admins a screen to remove a recipe or an account. Admins are set in the database today.

## Later

- **A rating from each cook:** every member rates a recipe and the page shows the average. One rating is stored per recipe today, set by the cook who shared it.
- **Your own photos:** upload a cover photo of the dish you made and have it stored with the recipe.
- **Backup:** download the whole cookbook as one file.

## Known bugs

- Cook mode finds times and ingredients in English steps only. In other languages it still shows every step, the full ingredient list and saved step times.
- `/api/search` accepts `filters.tags` but ignores them.
- Cuisine filters still compare names case-sensitively.
- `/search` shows only the first 20 results and has no next page.
- `/api/chat` builds its OAuth redirect URL from the request `Host` header and accepts an unlimited number of messages.
