# 列國征途：始源｜文件索引

玩家請由[首頁](../README.md)進入。這裡是開發、驗證和整理的入口，不取代正式規格或驗收證據。

| 找什麼 | 位置 |
| --- | --- |
| 現行完整玩法規格 | [v97 正式主規格](b6-v97/河谷戰役_vNext_平衡重構討論_v97.md)；[AGENTS.md](../AGENTS.md) 定義規格沿革與接續規則 |
| 主程式、可玩資產、驗證工具 | [src](../src)、[public](../public)、[scripts](../scripts)；不要把三者當作同一層 |
| 儲存／離線引擎與既有證據 | [B10 架構](validation/b10-final/ARCHITECTURE.md)、[可靠性矩陣](validation/b10-final/RELIABILITY-MATRIX.md)、[Android 驗收表](validation/b10-final/ANDROID-CHECKLIST.md) |
| 發行與公開試玩 | [版本與部署規則](RELEASE_METADATA.md)、[Pages 說明](PAGES_PREVIEW.md)、[發行紀錄](../CHANGELOG.md) |
| 維護及多語言 | [分支盤點](maintenance/BRANCH_INVENTORY.md)、[多語言前置與測試](localization/README.md)、[素材授權](maintenance/LICENSE_AUDIT.md) |
| 歷史參考 | [舊 README 索引](archive/readme/README.md)、[舊規格／文件](archive/)、[歷代驗證](validation/) |

## 收尾清單（2026-12-08）

盤點時公開試玩為 v0.31.18（`c3ee405`）。以下是未結案工作，不是新增規格。

| 工作 | 剩下什麼 |
| --- | --- |
| 系統驗證 | [#18 Android 更新與存檔](https://github.com/cadence-jameds/lieguo-zhengtu-origin/issues/18)：已合併修正，仍須實體 Android Chrome 重現更新→安全保存→接管→進度讀回。模擬不算真機。 |
| 長局驗證 | [#14 C4](https://github.com/cadence-jameds/lieguo-zhengtu-origin/issues/14)：玩家命令的保存確認與畫面更新仍需長局驗證，低階據點 AI 追蹤分開處理。[#37 歷史指令／戰鬥收據](https://github.com/cadence-jameds/lieguo-zhengtu-origin/issues/37) 和離線補算效能仍未完成；兩種效能門檻不可混算。 |
| UI／美術 | [#47 帝國導覽和奇觀 UI](https://github.com/cadence-jameds/lieguo-zhengtu-origin/issues/47)、[#48 特殊單位／奇觀美術](https://github.com/cadence-jameds/lieguo-zhengtu-origin/issues/48)：已有部分上線，逐項驗收剩餘狀態、六文明及手機窄版，不由本整理案結案。 |
| 等決定的獨立功能 | [Draft PR #78 傳統來襲情報](https://github.com/cadence-jameds/lieguo-zhengtu-origin/pull/78)：含待定的規模門檻，且基底已落後；先定玩法門檻，再移植、驗證，不能當作已合入。 |
| 多語言 | 可以與上面並行。先完成一條繁中原樣、英文可切換的最小玩家流程；規則、正式發行與歷史存檔不變。 |

收尾期間不要因同一個 Issue 中已有部分上線，就關閉未驗證的剩餘部分。新版本以公開頁面實際讀到的 Commit 為準，不以分支名稱或固定的套件基準版號推定。
