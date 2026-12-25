# Features

| File                                             | Covers                                                                 |
| ------------------------------------------------ | ---------------------------------------------------------------------- |
| [share-a-recipe.md](share-a-recipe.md)           | The form, the address, editing, deleting, refused links                |
| [browse-and-search.md](browse-and-search.md)     | Home, sorting, categories, search, phone and desktop layout            |
| [cook-a-recipe.md](cook-a-recipe.md)             | Servings, cook mode, timers, the count, favorites, shopping list       |
| [accounts-and-access.md](accounts-and-access.md) | What visitors and other cooks may not do, the cook's name, sign out    |
| [mcp.md](mcp.md)                                 | The `/api/mcp` tools, retries, refused calls                           |

Before any file: Launch, Helpers and Doctor from [SKILL.md](../SKILL.md) in this shell. Files are independent, and run in any order. All but the last step of accounts-and-access can run again.

A step passes when it prints the expected lines and no `FAILED:`. `Pantry tomato sauce` is always there: a sauce, without an author. Recipes made in a step carry the time in their title, so that a second run finds only its own.
