# App entries

One JSON file per app. The file name is the app's id in page links, for example
`nearbox.json` becomes `app.html?id=nearbox`. Files starting with `_` are ignored.

Only `name` is required. Leave out anything you don't know yet.

| Field | What it does |
| --- | --- |
| `name` | Display name. |
| `tagline` | One sentence shown in the list and at the top of the app page. |
| `description` | A short paragraph or two. Separate paragraphs with a blank line (`\n\n`). |
| `status` | `"coming-soon"` until files exist. It switches to available by itself once an installer or `web` link is there. |
| `version`, `updated`, `license` | Shown in the app page's details. `version` is read from file names when left out. |
| `color` | Accent colour as a hex value, like `"#0E9F9A"`. |
| `icon` | Path in this repo to a square PNG, SVG or WebP, like `"apps/icons/nearbox.png"`. Without it the first letter is shown. |
| `order` | Lower numbers come first in the list. |
| `filePrefix` | The start of the installer file names, like `"Nearbox"` for `Nearbox-Setup-0.5.4.exe`. Defaults to the name and id. |
| `features` | List of `{ "title": "...", "text": "..." }`. |
| `install` | Steps per platform: `{ "windows": ["...", "..."], "android": [...], "web": [...] }`. Platforms without steps get sensible default steps. |
| `requirements` | One line per platform: `{ "windows": "Windows 10 or 11" }`. |
| `usage` | Steps for the "How to use it" section. |
| `screenshots` | Paths in this repo, or `{ "path": "...", "caption": "..." }`. |
| `downloads` | Files stored outside the platform folders, like GitHub Release assets: `{ "platform": "windows", "url": "https://...", "size": 123, "label": "..." }`. |
| `web` | Address of a web app. Shows an **Open app** button. |
| `links` | Extra links, like `{ "source": "https://github.com/..." }`. |

Text can include `` `code` `` in backticks. HTML is shown as plain text.
