# Lieguo Origin

This repository contains the verified R3 v0.30.49 recovery history. Preserve existing commit SHAs and historical evidence. Do not force-push, mirror, reset, rewrite history, change game rules, or advance R3/R4 unless the human explicitly authorizes that work.

Use Node 22.13 or newer and npm ci. Run npm run typecheck and npm run build for source changes. Run tests with node scripts/verify-in-isolation.mjs full: older tests generate files under docs, so never run the full suite directly in the verified working tree. r3 mode excludes two legacy art files and is diagnostic, not a full-suite or Gate PASS. smoke is a limited non-Gate check.

The baseline has three known legacy art failures; B5 E1 is HOLD, Astra Gate is not PASS, and physical-phone testing is pending. Preserve these facts. Never change tests or acceptance records merely to obtain green CI.

Push development to a development branch. The current deploy-pages.yml automatically deploys tested main as an authorized public preview; ordinary PRs only validate. Formal release acceptance remains separate. Never merge or deploy without task authorization.

For read-only Cloud validation, report branch/HEAD, run typecheck, build and isolated smoke checks, and verify git status --porcelain stays empty. Do not commit, push, open a PR, edit tracked files, or declare release acceptance. Dependencies and temporary build/test outputs are allowed.

Do not commit credentials, private user saves, node_modules, dist, artifacts, raw browser traces, or ZIP/bundle archives. Existing synthetic scenario evidence remains historical provenance; ignore rules do not remove it from history.

For playable changes, add exactly one new releases/notes/<slug>.json (Traditional Chinese title and 1–10 completed player-visible notes). Copy the same JSON into the PR template release-notes markers; CI validates it from the pull_request event without new permissions. Do not edit merged notes, manually bump the baseline package version, claim spec-only work is finished, or write generated .release/dist files to Git. See docs/RELEASE_METADATA.md.

## Canonical master-spec versioning (user-approved, 2026-10-28)

The current **complete, authoritative** master specification is `docs/b6-v97/河谷戰役_vNext_平衡重構討論_v97.md` (player-approved P0-C-10 revision, 2026-10-31). Historical `docs/b6-v96/河谷戰役_vNext_平衡重構討論_v96.md` remains intact. Historical `docs/b6-v95/河谷戰役_vNext_平衡重構討論_v95.md`, `docs/b6-v94/河谷戰役_vNext_平衡重構討論_v94.md` and all older complete specifications must remain intact. For **every future user-approved master-spec revision**, copy the latest **entire** authoritative document to a new sequential `vNN` file under its new version directory, preserving all existing chapters; document changes and the new precedence in that new file. **Never repeatedly overwrite the same version-named master specification** or silently replace an old vNN document. Do not bump a master-spec version merely because code or UI release versions change; a new master-spec version needs the user's authorization. Keep implementation and historical DEMO source separate, follow the current spec's precedence, and never interpret a spec-only change as code or deployment approval.


## Repository and localization layout

- Start at `docs/README.md`. Keep the root README player-facing; file new maintenance and localization notes under `docs/maintenance/` and `docs/localization/`, not as new root README variants.
- Preserve historical specifications, validation evidence, and their recorded paths. Archive stand-alone historical README snapshots under `docs/archive/readme/` only after checking incoming links, evidence references, and build/CI usage.
- `main` is the public preview source. Branch age is not evidence that its commits reached main. Check exact branch heads, ancestry, open pull requests, and recovery/reference use before proposing branch deletion. Do not rewrite or import historical work solely to reduce the branch count.
- Localization changes display text, not engine identifiers, names already stored in player saves, battle-report access, outcomes, or serialized save format. See `docs/localization/README.md` before extracting strings.
