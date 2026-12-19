# Publishing the spec-kit extension

How to publish the **spec-kit extension** (`id: companion`) to the github/spec-kit community catalog. This is **separate** from publishing the VS Code extension (that's `/publish` → `v*` tag → `release.yml` → Marketplace). Source of truth for requirements: [github/spec-kit EXTENSION-PUBLISHING-GUIDE.md](https://github.com/github/spec-kit/blob/main/extensions/EXTENSION-PUBLISHING-GUIDE.md).

## ⚠️ Tag namespace (do not collide with the VS Code release)

`release.yml` publishes the VS Code extension on any **`v*`** tag. The spec-kit extension MUST therefore use a **prefixed** tag so it never triggers a Marketplace publish:

```
speckit-ext-v0.2.0      ✅  (does not match v*)
v0.2.0                  ❌  matches v* → would publish the WRONG thing to the Marketplace
```

## Release order: spec-kit first

The VS Code extension bundles a copy of `apps/speckit-extension/extension.yml` and compares it against the version installed in the user's project to say "your spec-kit commands are out of date". So the spec-kit extension is released first and the VS Code extension packaged after, which is the order `/publish-all` runs. Packaged the other way, the `.vsix` expects the previous version and nobody hears about the new one until the next VS Code release. A `.vsix` bundling a manifest *ahead* of what `companion-latest/companion.zip` serves is worse: every user is told they are behind, the update reinstalls the same version, and nothing clears. The extension limits that one to a single wasted click per project, but the release still has to be fixed.

## Process

1. **Bump** `apps/speckit-extension/extension.yml` `extension.version` (semver).
2. **Update** `apps/speckit-extension/CHANGELOG.md` — new dated section; keep prior versions.
3. **Verify** the pre-submit checklist below.
4. **Commit** to `main` (e.g. `chore(speckit-ext): release v0.2.0`).
5. **Build the archive** — a **`.zip`** (the installer rejects `.tar.gz` with `BadZipFile`) with a **single top-level dir** `companion-<X.Y.Z>/` holding `extension.yml` at its root. The repo source-archive does **not** work, because the extension lives in a subdir (`extension.yml` wouldn't be at the archive root). The package is an **allow-list of runtime files only** — copy just what the installed extension runs, not the whole source tree:
   ```bash
   V=0.2.0
   rm -rf /tmp/cb && mkdir -p /tmp/cb/companion-$V/scripts
   cd apps/speckit-extension
   cp extension.yml LICENSE /tmp/cb/companion-$V/
   cp -R commands workflows /tmp/cb/companion-$V/
   python3 scripts/package-manifest.py --copy-to /tmp/cb/companion-$V/scripts
   cd - >/dev/null
   ( cd /tmp/cb && zip -rq companion-$V.zip companion-$V )
   ```

   **What ships (and what doesn't).** The package carries `extension.yml`, `LICENSE`, `commands/`, `workflows/`, and the runtime scripts. **Which scripts those are is not restated here** — `package-manifest.py` is the single source of truth, and `--copy-to` fills the archive straight from it. That is deliberate: this list used to be typed out in prose in two places, drifted behind the commands that call the scripts, and shipped an archive missing five of them, which left the adoption, drift, and coverage commands unrunnable for anyone who installed from a release (#432). Run `python3 scripts/package-manifest.py --list` to see the current set.

   The archive deliberately **omits** README, CHANGELOG, ROADMAP, `docs/`, `examples/`, the build-only `nodes/`+`presets/` sources, the build/test scripts, `tests/`, and `assets/`. The catalog page renders README/CHANGELOG from the GitHub blob URLs below — they're not needed inside the zip. This is still an **allow-list**; don't swap it back to a `tar --exclude` deny-list, or new docs/sources will silently bloat the package again.

   **`--copy-to` leaves the destination holding exactly that list.** It clears any scripts already sitting there first, so a reused staging dir can't slip a leftover (say, a build-only script from an older layout) into the zip. It only ever removes loose `.py` files, never recursively: a destination holding anything else — a subdirectory, a document, the `apps/speckit-extension/scripts/` source tree itself — is refused with the offending entries named, so a mistyped path can't be emptied.

   **The list cannot silently fall behind again.** `package-manifest.py --check` derives what the shipped commands actually reach for — scanning the command bodies, then following each script's own imports — and fails if that disagrees with the packed set in either direction, naming the offending script. It runs in CI on every PR, and `--copy-to` refuses to build an archive from a failing list. A new command that calls a new script now blocks the build until the script is packaged.
6. **Create the GitHub release** with a **prefixed tag** (`speckit-ext-v0.2.0`) and attach the version-named zip (archival):
   ```bash
   gh release create speckit-ext-v$V /tmp/cb/companion-$V.zip --title "..." --notes-file <CHANGELOG [X.Y.Z]> --target main
   ```
7. **Refresh the stable `companion-latest` asset** — the README/install docs point users at a *stable* URL so install/update never needs a version edit. Force-replace `companion.zip` on a reusable `companion-latest` **prerelease** with the same build:
   ```bash
   cp /tmp/cb/companion-$V.zip /tmp/cb/companion.zip
   if gh release view companion-latest >/dev/null 2>&1; then
     gh release upload companion-latest /tmp/cb/companion.zip --clobber
   else
     gh release create companion-latest /tmp/cb/companion.zip --title "SpecKit Companion (latest)" --prerelease --target main
   fi
   gh release edit companion-latest --prerelease   # idempotent — re-asserts prerelease every run
   ```
   > Use `if/else`, not `view && upload || create`: with the `&&…||` chain a transient `upload` failure falls through to `create` and then errors on the already-existing tag, masking the real fault.
   **Why a dedicated tag, not `/releases/latest`:** this is a two-product repo — `release.yml` publishes the VS Code extension on `v*` tags, and those releases interleave with `speckit-ext-v*` in one GitHub releases list. GitHub's `/releases/latest` resolves to the newest non-prerelease across **both** products, so `…/releases/latest/download/companion.zip` would 404 the moment the next VS Code `v*` release is cut. The stable URL `…/releases/download/companion-latest/companion.zip` resolves **by tag** and is immune to that interleaving. The `--prerelease` flag keeps `companion-latest` out of `/releases/latest`; the non-`v*` tag keeps it from triggering the Marketplace publish.
8. **Verify the deployed install** in a scratch dir (simulate a user), from the **stable** URL: `mkdir -p /tmp/v/.specify/extensions && cd /tmp/v && yes | specify extension add companion --from https://github.com/alfredoperez/speckit-companion/releases/download/companion-latest/companion.zip --force` → `specify extension list` shows the version + all commands. Note: the **`companion` name arg is required**, the URL must be **HTTPS**, and a raw-URL install shows a one-time "untrusted source" prompt. If a prior local install left inconsistent emission dirs, nuke all `speckit-companion-*` / `speckit.companion.*` artifacts first.

   **What a real install looks like** (so the output below isn't mistaken for an error):

   - **Untrusted-source prompt** — installing from a raw release URL (not yet catalog-listed) shows a one-time `⚠ Untrusted Source` box with the URL and `Continue with installation? [y/N]:`. Answer `y` (or pipe `yes |`). This is expected until the catalog lists `companion`.
   - **Already-installed guard** — if a prior `companion` is present, the install aborts with `Extension 'companion' is already installed. … retry with --force`. Either `specify extension remove companion` first (config is backed up to `.specify/extensions/.backup/companion/`) or re-run with `--force`.
   - **Stale/corrupted leftover** — `specify extension list` may show an old `✗ companion (v0.1.0) … ⚠️ Corrupted extension, Commands: 0`. Remove it (`yes | specify extension remove companion`) before installing the current release; the fresh install reports `✓ Extension installed successfully! SpecKit Companion (vX.Y.Z)` and lists every command in `extension.yml`.
   - **"Configuration may be required" footer** — a successful install ends with `⚠ Configuration may be required / Check: .specify/extensions/companion/`. This is **informational, not a failure** — it points at the installed extension dir; no manual config step is needed for companion.
9. **Submit to the catalog** — file an **issue** on github/spec-kit using the **Extension Submission** template (NOT a PR). Maintainers verify metadata + URL reachability and add the entry to `extensions/catalog.community.json`. Review is 3–7 business days. Only then does the by-name `specify extension add companion` resolve. The catalog **pins each entry to a version-specific asset** (`download_url` → `speckit-ext-v<X.Y.Z>/companion-<X.Y.Z>.zip`), so declared `version` and downloaded bits always agree — this is what every other catalog entry does. (The `companion-latest` rolling asset still exists, but it's for our own `--force` re-install URL, not the catalog.)
10. **For later updates** — because the catalog is version-pinned, a **minor or major** release needs the entry bumped (`version` + `download_url`, plus a re-sync of `requires` / `provides.commands` / `provides.hooks` / `tags` from `extension.yml`). **This is filed as another [Extension Submission] issue, never a PR.** The guide is explicit — *"Do not open a pull request directly to edit `extensions/catalog.community.json`"*, and *"to update an extension that is already in the catalog (e.g., for a new version), file a new [Extension Submission] issue with the updated version, download URL, and any other changed fields."* We learned this the hard way: github/spec-kit#3937 was closed unmerged for exactly this. Run **`/submit-catalog-update`**, which renders the issue body from the live upstream issue-form template (so our headings cannot drift from theirs) and files it with `gh`. **Patches (`x.y.Z`) skip the catalog entirely** — catalog users stay on the current minor and patch fixes ride the rolling `companion-latest` URL. Existing users update by re-running their install against `companion-latest` with `--force`.

The whole flow is automated by the `/publish-speckit-ext` skill; the catalog step is `/submit-catalog-update`.

## Pre-submit checklist (mapped to the guide)

- [x] `id` lowercase-with-hyphens — `companion`
- [x] `version` semver — matches `extension.yml` `extension.version` (e.g. `X.Y.Z`)
- [x] `description` < 100 chars — 88
- [x] `repository` valid public GitHub URL
- [x] `homepage` present
- [x] `license` field + **LICENSE file** in `apps/speckit-extension/`
- [x] `tags` 2–5, lowercase — `spec-driven-development`, `tracking`, `companion`
- [x] every `provides.commands[].file` exists (`check-command-emissions.py` checks this on every build)
- [x] `README.md` + `CHANGELOG.md` present
- [ ] **No version-pinned install download URL in shipped code/docs** — the in-editor Install/Update must point at the stable rolling `companion-latest/companion.zip` asset, never a `speckit-ext-vX.Y.Z` / `companion-X.Y.Z.zip` pin (a pin makes "Update" a silent downgrade). This must return **nothing** before tagging:
  ```bash
  grep -rnE 'releases/download/(speckit-ext-v[0-9]|companion-[0-9])' apps/vscode/src apps/speckit-extension README.md
  ```
- [ ] GitHub release created with a `speckit-ext-v*` tag + archive URL
- [ ] Extension Submission issue filed (minor/major only — `/submit-catalog-update`)

## Catalog submission

The submission values are generated at run time by `/submit-catalog-update`, from `extension.yml` plus the **live** catalog entry. There is deliberately no paste-ready copy here — the one that used to live in this file drifted to `0.11.0`, `>=0.8.5`, a six-command list, and a `companion-latest` download URL that contradicted the version-pinning rule above.

Two display constraints the generator already honors, worth knowing if you ever hand-check a submission:

- `documentation` must be a specific `.md` blob URL (`…/apps/speckit-extension/README.md`). A directory URL renders the catalog page blank.
- The community site shows the newest GitHub **release tag**, not the catalog `version` — so the page can read current while the pinned metadata is stale.

## Catalog page display gotchas (community site)

The community site (`speckit-community.github.io/extensions/<id>`) is a static site that bakes two things at build time. Both behave differently than the catalog `version`/`description` fields suggest, and both are sharper for us because the extension lives in a **subdirectory of a monorepo** rather than its own repo:

- **`documentation` IS the rendered README.** The page's main content area is whatever the catalog `documentation` URL points at, fetched as markdown. **It must be a specific `.md` file** (`…/apps/speckit-extension/README.md`), never a directory — a directory URL fetches nothing and the page renders a blank README (`readmeContent: null`). This is why the snippet above sets `documentation` explicitly.
- **The displayed version is the GitHub release tag, not the catalog `version`.** The site shows the repo's release tag (with a `release` badge). Because our tag is **prefixed** (`speckit-ext-v*`, required so the release doesn't trigger the VS Code Marketplace publish on `v*`), the page shows `speckit-ext-v0.3.0` instead of `0.3.0`. It also tracks whichever release is newest in the repo, so a later VS Code `/publish` (a `v*` tag) can surface on the companion page. A dedicated single-purpose repo with clean `v*` tags (README at root, standard `archive/refs/tags/v*.zip` install) is the only way to get a clean version + install line matching the other catalog extensions; the monorepo can't without colliding with the Marketplace release tag.

## Reading usage

The spec-kit extension sends nothing, so its usage is read from three places:

- **Installs through the stable URL**: the running log in the notes of the [`companion-latest` release](https://github.com/alfredoperez/speckit-companion/releases/tag/companion-latest). The release flow appends one line per release, because replacing the asset resets GitHub's counter.
- **Downloads of the versioned zips**: `gh api repos/alfredoperez/speckit-companion/releases --paginate -q '.[] | select(.tag_name|startswith("speckit-ext-v")) | [.tag_name, ([.assets[].download_count]|add // 0)] | @tsv'`.
- **Share of VS Code users who have it**: the install-rate query in `apps/vscode/docs/telemetry.md`, under HogQL samples.

Download counts include CI, bots and the maintainer's own installs, and nothing here shows use after install.
