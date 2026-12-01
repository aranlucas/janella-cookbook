# Roadmap

## Now

- **Ask about my recipes:** the AI assistant can search and open saved recipes, not just give generic cooking advice.
- **What can I make?** Enter what's in the fridge and see saved recipes ranked by fewest missing ingredients, in the app and through MCP `list_recipes`.
- **Scale a recipe:** change the servings on a recipe page and every quantity adjusts.

## Next

- **Plan the week:** pick recipes for the week and get one combined shopping list with merged quantities.
- **A shopping list that sticks:** the list is saved on the server, so it survives closing the tab and opens on your phone at the store.
- **Cook mode:** one step at a time in large type, with the screen kept awake and tap-to-start step timers.
- **Notes from each cook:** "I made this" asks what you changed and keeps it in the recipe's cooking history.

## Later

- **Family sign-in:** invited family members log in and can add or edit recipes. This is needed before the site can go without Vercel deployment protection.
- **Your own photos:** upload a cover photo of the dish you made and have it stored with the recipe.
- **Backup:** download the whole cookbook as one file.

## Known bugs

- Vercel builds have failed since 2026-12-01 because `DATABASE_URL` is missing from the build environment. Production still serves the 2026-10-29 build, so the BGE-M3 search change (#140) and everything after it is not live.
- `/api/search` accepts `filters.tags` but ignores them.
- Semantic search drops non-ASCII cuisine filters (for example "Créole") and compares cuisine case-sensitively.
- Searching with `?q=` on `/recipes` cannot page past the first few pages of results.
- `/search` shows only the first 20 results and has no next page.
- `/api/chat` builds its OAuth redirect URL from the request `Host` header and accepts an unlimited number of messages.
