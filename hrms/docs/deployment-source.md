# 人資部署來源

正式站：`https://hrms.8sots.com.tw`，Vercel project：`8sots-hrms`。

GitHub 來源固定為 `shxck888/8sots` 的 `main`，Vercel Root Directory 固定為 `hrms`。同一個 repository 根目錄是餐廳官網，更新人資時只提交 `hrms/` 的內容。若本機工作區根目錄只有人資程式，須先將檔案映射到隔離 checkout 的 `hrms/`，不能直接將本機根目錄覆蓋 GitHub 根目錄，也不能一起提交本機看起來被刪除的官網檔案。

## 避免更新官網覆蓋人資

`vercel.json` 設定 `ignoreCommand: node scripts/ignore-unaffected-build.mjs`；Vercel project 的 Ignored Build Step 使用同一命令。

腳本在 `hrms` 根目錄比較 `VERCEL_GIT_PREVIOUS_SHA`（該分支最後成功部署）與 `VERCEL_GIT_COMMIT_SHA`，範圍只有 `hrms/`。官網獨立變更回傳 0，跳過人資建置；人資變更回傳 1，繼續建置。首次部署、相同 commit 的重新部署、缺少歷史或無法比對時都繼續建置，避免漏掉必要更新。不以單一前一筆 commit 判斷，因此多筆官網／人資提交混合推送也會正確建置。

參考：[Vercel ignoreCommand](https://vercel.com/docs/project-configuration/vercel-json#ignorecommand)、[上一個成功部署的 SHA](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_git_previous_sha)。

## 更新流程

1. 從 GitHub 最新 `main` 建立隔離 checkout，保留根目錄的官網版本。
2. 更新 `hrms/`；排除 `.env.local`、`.vercel`、`node_modules`、`.next`、`.tsbuildinfo`、資料庫匯出與 `.DS_Store`。
3. 執行 `npm test`。部署隔離測試會建立暫存 Git repository，實測官網變更跳過、人資變更建置、多筆提交、首次部署與缺少歷史的處理。
4. 完成正式建置／TypeScript 驗證後，將同一份已驗證來源提交至 `main`。推送前確認根目錄官網 tree 沒有任何變更，且遠端沒有其他新提交；不可 force push。
5. 等待 GitHub 觸發的 Vercel deployment Ready，確認其 Git SHA 與推送 commit 一致、正式網域指向該 deployment。
6. 在正式頁唯讀檢查薪資例外、投保自動帶入、調整選單、簽收與排班。驗證不儲存薪資設定、不重算、不發布測試班表、不建立正式測試簽收。

緊急修復若先使用 CLI 部署，仍須將完全相同的來源同步回 GitHub，再驗證 Git 部署版本；不能只以 CLI deployment 作為唯一版本記錄。

## 2027-01-01 還原依據

最後正常完整版本為 `dpl_9icLpUaLPFgqKWH8RvpJEeyzD6os`。其 356 個來源檔案與本機比對，355 個 SHA-1 完全相同，唯一差異為後續更新的 `CHANGELOG.md`。首次以該完整版本還原 GitHub `hrms/`，再加入部署隔離規則與測試時鐘修正。未變更正式資料庫。其後同日依官方公告新增 116 年度自動試算並修正日期輸入，年度規則與來源核對見 [116 年度規則](statutory-rules-2027.md)。
