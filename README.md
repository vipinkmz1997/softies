# Softies

Every app built so far, with installers for Windows, macOS, Linux and Android,
and a download site with its own page for each app.

**Site:** https://vipinkmz1997.github.io/softies/

## What's in this repo

| Folder | What goes in it |
| --- | --- |
| `windows/` | `.exe`, `.msi`, `.msix`, portable `.zip` |
| `mac/` | `.dmg`, `.pkg`, `.zip` |
| `linux/` | `.AppImage`, `.deb`, `.rpm`, `.flatpak`, `.tar.gz` |
| `android/` | `.apk`, `.aab` |
| `apps/` | One `<app>.json` per app: name, description, features, install and usage steps |
| `site/` | The download site (plain HTML, CSS and JavaScript, no build step) |
| `scripts/` | `build_catalog.py`, used by the publish workflow |

## Add or update an app

1. **Upload the installer** to the platform folder. Put the app's name and
   version in the file name, for example `windows/Nearbox-Setup-0.5.4.exe` or
   `android/Nearbox-0.5.4.apk`. You can also use a subfolder named after the
   app, like `windows/nearbox/Setup.exe`.
2. **Describe the app** in `apps/<app>.json`. Copy `apps/_template.json` to
   start. `apps/README.md` lists every field.
3. **Push to `main`.** The site reads the repository live, so the new file
   shows up within a few minutes. There is nothing to edit in the site itself.

When a newer version is pushed, the site offers the highest version number as
the main download and lists the others as older versions. Delete old files
when they are no longer needed, to keep the repo small.

A file that doesn't match any app in `apps/` still shows up, named after the
first word of its file name, so new apps appear even before they are described.

### Files over 100 MB

GitHub refuses files over 100 MB in a normal commit. For those:

- **GitHub Releases (recommended):** create a release in this repo, attach the
  file, and add it to the app's `downloads` list in `apps/<app>.json`:

  ```json
  "downloads": [
    { "platform": "windows", "url": "https://github.com/vipinkmz1997/softies/releases/download/myapp-1.0.0/MyApp-Windows.zip", "size": 145752064 }
  ]
  ```

  Release files can be up to 2 GB and don't count against the repo's size.
- **Git LFS:** add a pattern for the file to `.gitattributes`, as Lumora does.
  The site reads the real size from the LFS pointer and links to
  `github.com/.../raw/main/...`, which serves the real file. Git LFS has a
  monthly download allowance on free accounts, so Releases are the better
  choice for large files that get downloaded often.

## Web apps

Apps that run in the browser have no installer. Give them a `web` address in
`apps/<app>.json` and the site shows an **Open app** button instead of a download.

## How the site is published

`.github/workflows/publish-site.yml` runs on every push to `main`, after the
Lumora sync and once a day. It copies `site/` to the `gh-pages` branch together
with `catalog.json`, a snapshot the site uses if GitHub's API is busy.
Installers stay on `main` and are never copied.

To preview the site locally, run `python3 scripts/build_catalog.py` and open
`_site/index.html` through any local web server, for example
`python3 -m http.server -d _site`.
