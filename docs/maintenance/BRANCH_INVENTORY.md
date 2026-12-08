# GitHub 分支盤點

盤點：2026-12-08，基準 `main` `c3ee4050987f479a297471c6c29293905c5f883a`（Pages v0.31.18）。整理分支不列入原始盤點。

35 條遠端分支中，`main` 1 條、19 條的提交已完全包含於 `main`、15 條另有提交。19 條之中，5 條保留明確的發布／恢復／歷史入口；其餘 14 條經核對仍無獨有提交、沒有開著的 PR、現行工作流程未具名引用後，已移除遠端分支名稱。加入本整理分支後，GitHub 實查為 22 條（含本整理分支）；其他分支的 Commit 均未移動。提交存在不等於檔案無差異，功能已由接續 PR 上線也不等於原始提交完全合入。

## 處置規則

- 保留 `main`、開著的 PR、恢復與參考分支。新增多語言施工從已驗證的 `main` 起新分支，不從歷史分支取底。
- 有獨有提交的分支先保留，其內容不為了清空分支而合併。已被後續 PR 取代者仍須先確認差異和保留方式。
- 移除遠端分支前，重新取 head 並核對是否仍為 main 祖先、是否有新 PR、工作流程或外部依賴；保留完整 SHA 以便需要時重建。禁止強推或改寫歷史。

| 分支 | 當時 Commit | 落後／獨有提交 | 建議處置 |
| --- | --- | ---: | --- |
| `chore/release-metadata-issue16` | [`be0547b3a4`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/be0547b3a4419dacd58a3b26ce81dda266f2f28f) | 476／0 | 已移除分支名；提交留在 main 歷史 |
| `codex/github-cloud-pages-integration` | [`308a2dffac`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/308a2dffaca155cbe26827d68cbe3cdae7de55c3) | 519／0 | 已移除分支名；提交留在 main 歷史 |
| `deliverables/building-tree-20261027` | [`a137c292e7`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/a137c292e7c9f36a586df650bf11bde7c3655837) | 373／1 | 保留：獨有提交或交付／實驗參考 |
| `docs/art-bible-v1-20261028` | [`e8a21f8711`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/e8a21f8711f6bc349f3d8743385cf1a5a2617256) | 367／1 | 保留：獨有提交或交付／實驗參考 |
| `docs/update-readme-v03049` | [`a539838112`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/a5398381129228f6849e10cb07d94536c14c0d98) | 515／0 | 已移除分支名；提交留在 main 歷史 |
| `docs/v92-player-quests-80-20261013` | [`1571719a8b`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/1571719a8bbe3df17eb193595da0f0c30386622b) | 514／3 | 保留：獨有提交或交付／實驗參考 |
| `docs/v93-integrated-player-quests-20261013` | [`c0228c4bad`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/c0228c4bad102ae37fe6bf086e95f79ac47e0a43) | 513／5 | 保留：獨有提交或交付／實驗參考 |
| `docs/v94-exile-eligibility-20261016` | [`7527e3968b`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/7527e3968b5fe14041b66847c0dd4a57c9c6fa17) | 490／0 | 已移除分支名；提交留在 main 歷史 |
| `docs/v94-same-civ-craftsman-free-castle-20261016` | [`c36c429380`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/c36c429380554f2e6d06d4b68d3d81f8ae92f667) | 487／0 | 已移除分支名；提交留在 main 歷史 |
| `docs/v94-scout-defender-report-rights-20261016` | [`81c2b515ca`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/81c2b515caa9f4e98d1e1f21ee55021fdf1e6145) | 484／0 | 已移除分支名；提交留在 main 歷史 |
| `dot/city-wall-build-marker` | [`18106d8074`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/18106d80740265c6a4adea451be810228672b3b9) | 127／2 | 保留原始證據；上線接續 #85 |
| `dot/traditional-incoming-intelligence` | [`bc16ad7869`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/bc16ad786913c87d66c58f90bc725276c7faa096) | 127／2 | 保留；[Draft #78](https://github.com/cadence-jameds/lieguo-zhengtu-origin/pull/78)，待門檻決定及移植 |
| `experiment/p0-c-9-main-06c4-20261018` | [`fa038a00d3`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/fa038a00d3aa5a500cb055176164a907495b6212) | 465／33 | 保留：獨有提交或交付／實驗參考 |
| `feat/admin-city-management` | [`8ebde35ecf`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/8ebde35ecff0b9807fb33b6702ce8d07cb30ee96) | 127／2 | 保留原始證據；上線接續 #100 |
| `feat/art-feedback-transport-20261029` | [`b52dfe7bdb`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/b52dfe7bdb27b865596c8b368088413bf74afd9e) | 360／3 | 保留：獨有提交或交付／實驗參考 |
| `feat/recruitment-tiers-after-current-carry` | [`8f8efda2e7`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/8f8efda2e7d6bf3dce42de7c6366f652b9351c4e) | 96／2 | 保留原始證據；上線接續 #101 |
| `feat/wonder-player-auto-supply-20261027` | [`5854931b4c`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/5854931b4c168738d561e292843f678eb1887642) | 376／2 | 保留：獨有提交或交付／實驗參考 |
| `fix/formal-save-load-cooperative-20261013` | [`8a5c4594a3`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/8a5c4594a392a286bde074474cc9c3d77a03706f) | 500／0 | 已移除分支名；提交留在 main 歷史 |
| `fix/imperial-map-unit-carry` | [`1c8b0bb851`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/1c8b0bb851d651a54cf1418ab7416e4279ce4448) | 123／2 | 保留原始證據；上線接續 #88 |
| `fix/issue18-update-readme` | [`79fbea74fc`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/79fbea74fcd60c552648dbe8724e2c5e66d243b7) | 466／0 | 已移除分支名；提交留在 main 歷史 |
| `fix/p0-v2-replay-player-orders-20261014` | [`b77dda62c4`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/b77dda62c40e8b5a2125fc58dc4bdd4c7e36b763) | 493／0 | 已移除分支名；提交留在 main 歷史 |
| `fix/recruitment-tier-cards` | [`05cb48e20b`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/05cb48e20b517ae6dc91e1c93bb7f7a496774efe) | 123／4 | 保留原始證據；上線接續 #101 |
| `fix/resource-art-level-10` | [`695afb6e1f`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/695afb6e1f29bbaab7694d864449d48dd53f6103) | 517／0 | 已移除分支名；提交留在 main 歷史 |
| `perf/b10-p0-offline-profile` | [`87da678382`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/87da678382be88040ddf38a6183e45d5c458e4b5) | 125／0 | 已移除分支名；提交留在 main 歷史 |
| `perf/b10-p1-offline-command-evidence` | [`0bd1a33bbf`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/0bd1a33bbfe173fc1e8b67a17eab66b5f4c3407f) | 123／0 | 已移除分支名；提交留在 main 歷史 |
| `perf/b10-p2-late-game-reliability` | [`8f797ba66c`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/8f797ba66cbef2d382281ac8c978d61a97a5cd0c) | 119／0 | 已移除分支名；提交留在 main 歷史 |
| `perf/b10-p3-completed-research` | [`76eb7f68b0`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/76eb7f68b0172f4f651dbc6d64de41155012a631) | 117／0 | 已移除分支名；提交留在 main 歷史 |
| `recovery-b8` | [`4ed0f1073a`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/4ed0f1073aafbc675b24bf8351818e76a45a76a9) | 522／0 | 保留：發布／恢復／歷史入口 |
| `reference/demo-v0.30.2` | [`44728f7490`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/44728f749044c1a5f1ad4fe47f1eccc391c7d9b2) | 465／1 | 保留：獨有提交或交付／實驗參考 |
| `release` | [`695afb6e1f`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/695afb6e1f29bbaab7694d864449d48dd53f6103) | 517／0 | 保留：發布／恢復／歷史入口 |
| `stage2-r4-integration` | [`01944c4ba1`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/01944c4ba1258960291b613f4070fcfdb57a9796) | 479／0 | 保留：發布／恢復／歷史入口 |
| `test/p1-army-recruit-lag-evidence-20261031` | [`afd7abcec0`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/afd7abcec00ac1660b1bcfc411fc0171c87dc38e) | 338／1 | 保留：獨有提交或交付／實驗參考 |
| `v94-ui-integration` | [`57949b45a5`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/57949b45a5ce9e131488632da79e4505734cea2d) | 472／0 | 保留：發布／恢復／歷史入口 |
| `work/r3-browser-verification` | [`d7ceb4df97`](https://github.com/cadence-jameds/lieguo-zhengtu-origin/commit/d7ceb4df97bdc9ebb58241285132c02ada7081f0) | 521／0 | 保留：發布／恢復／歷史入口 |
