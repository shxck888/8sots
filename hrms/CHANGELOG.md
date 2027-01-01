# Changelog

## 2027-01-01（116 年度試算與生效日期修正）

- 投保及所得稅自動試算支援 115／116（2026／2027）年度。116 年一般勞保下限 30,900、普通事故費率 12%；就保使用獨立級距及 50,600 上限；健保下限 30,900；勞退 30,300 級改為 30,900。保留部分工時低薪級距、未投保的明確零值、各險別上限及 115 年回查。
- 匯入官方 116 年所得稅 ODS 的 840 個薪資區間、10,080 個扣繳值，附來源與 SHA-256；逐項確認與 115 年表相同。非居住者 6%／18% 分界依給付年度最低工資改為 46,350 元；超表公式與居住者 2,000 元免扣繳規則經官方資料核對後保留。
- 修正生效日期變更會重建整份表單、失去輸入焦點及未儲存月薪的問題。切換 2026/12/16、2027/01/01 時保留表單與進階設定狀態，依年度重算級距及預設扣繳年度。伺服器按投保生效年度驗證級距、重新計算所得稅，備註記錄投保年度並相容既有格式。
- 53 個測試檔、427 項測試通過，含跨年度邊界、就保獨立上限、官方稅額、伺服器保存驗證及 2026/12/16；新增瀏覽器日期焦點／月薪保留的回歸測試。Vercel 正式建置驗證 `dpl_9NjQNU9SyEMwK7MJyTpuisWzJxnz` Ready。未寫入公司費率或員工投保版本、未重算正式薪資；公司尚無正確 116 年費率版本時，試算採法定 12% 並提示建立正式計薪版本。完整來源與核對說明見 `docs/statutory-rules-2027.md`。

## 2027-01-01（已部署）

- 完整人資版本同步：以最後正常版本 `dpl_9icLpUaLPFgqKWH8RvpJEeyzD6os` 的來源清單比對，356 個檔案中 355 個與本機 SHA-1 完全一致，唯一差異為更新紀錄；以此完整來源同步 GitHub `main` 的 `hrms/`，保留 repository 根目錄的官網內容。恢復投保／所得稅自動帶入、薪資局部調整與選單、領薪簽收、預支、出勤證據、有薪假排班及休息日加班等原有功能；未更新正式資料庫或重算薪資。
- 新增 `scripts/ignore-unaffected-build.mjs`，並在 `vercel.json` 與 Vercel Ignored Build Step 使用相同命令。以該分支最後成功部署的 SHA 比對 `hrms/` 範圍；官網單獨變更跳過人資建置，人資變更、多筆混合提交、首次／手動重部署與缺少歷史均按情況正確處理。四項真實暫存 Git repository 測試通過；部署來源與操作注意事項補入 `AGENTS.md` 及 `docs/deployment-source.md`。
- 修正測試 fixture 的跨年日期依賴：只在歷史請假申請與特休顯示測試固定日期，其餘簽收修訂與稽核仍使用遞增時間。完整 53 個測試檔、417 項測試通過；完整版本 Vercel 建置驗證 `dpl_89HNVN5fCQzY2K4fQ5yxKycotu7a` Ready。投保／所得稅自動試算仍依原版支援的 115（2026）年度，未宣稱更新 116 年度參數。
- 薪資「例外 N 項」無法點擊的原因為 2026-12-27 官網 GitHub 提交 `77f72f249cca4fe2b222f41979112c271b2651e8` 觸發人資自動部署 `dpl_BcbrkPLuWQDQNoGMXMXoFfaRuaD4`，以 GitHub 中較舊的 `hrms` 薪資頁覆蓋先前的明細視窗；正式頁只剩例外數量文字。
- 從該正式提交建立隔離副本，只補回例外按鈕、依日期列出的項目與「查看當日出勤」視窗，包含權限、來源快照與租戶／員工範圍檢查；補齊已存在的餐休唯讀 RPC 型別。未更動資料庫、薪資計算、人工調整或發布狀態。本機完整新版仍保留，未以舊版覆蓋工作區。
- 15 項相關測試及 Vercel 正式 TypeScript／完整建置通過；`dpl_6AYTHPFLW5QxAQR5oRuqRD67BMEP` 已 Ready 並切換至 `hrms.8sots.com.tw`。正式頁實測可列出四筆例外、開啟當日原始打卡與系統餐休、Esc 返回例外清單；部署前後 14 位員工的薪資列文字完全一致，未重算或寫入正式薪資。
- 初次緊急修復差異保存於 `docs/payroll-exception-restore-20270101.patch`；其後同日已進行上述完整來源同步及部署隔離，保留本機既有工作區與暫存區變更。

## 2026-12-01（已部署）

- 薪資草稿的加項選單新增「投票日額外加一日工資」，沿用本期月薪 ÷ 30、四捨五入至整數元及可手動修改金額；保留國定假日加項，選單支援上下鍵與 Enter。
- 以當時正式 deployment `dpl_FHA8dBX3dgB7Cbn55pzcoSVHbj2z` 的來源清單建立部署快照；比對新舊來源雜湊，應用程式只修改 `adjustment-form.tsx`、`payroll-adjustment-presets.ts`，另排除 TypeScript 建置快取。沒有資料庫變更。
- Deployment `dpl_9icLpUaLPFgqKWH8RvpJEeyzD6os` 通過正式建置及 TypeScript，Functions 維持東京 `hnd1`，已切換至 `hrms.8sots.com.tw`；正式健康檢查正常。實測滑鼠與鍵盤選取新舊加項均帶入 1,833 元，部署前後 13 位員工的薪資列內容完全一致；未新增調整或重算正式薪資。
- 完整測試 410 項通過、3 項失敗；正式舊版副本重跑結果相同，失敗由固定九月特休日期超出申請期限及依賴資料造成。完整 Lint 的 3 個錯誤與 3 個警告亦由舊版重現；本次兩個檔案 Lint 通過。

## 2026-11-10（已部署）

- 正式站被舊版 GitHub 自動部署覆蓋後，恢復週排班的兩項有薪假選項，並明確標示「特休（扣特休額度）」「店內年假（不扣特休）」。草稿不扣抵；發布後特休扣抵餘額，店內年假全薪、不扣法定特休。
- Deployment `dpl_4BuDLZJDNqHEo5zAHXodGShfEFTo` 已通過正式建置與 TypeScript 並切換至 `hrms.8sots.com.tw`。正式週排班 98 格均確認包含兩項選單，未儲存或發布測試班表。
- 排班／員工班表 16 項測試及有薪假完整發布整合測試通過。整合檔另有兩項既有失敗：固定 `2026-09-08` 請假資料超出往前 62 天限制，造成薪資流程及依賴其紀錄的稽核斷言失敗，與本次選單無關。

## 2026-11-01（已部署）

- 修正已發布排休在薪資重新試算後仍殘留舊缺卡例外：`calculate_payroll_draft` 先依當期最新已發布班表重算出勤，再只採用本次批次結果。無打卡的排休日不會混入舊版上班日；排休日若有真實打卡仍保留未排班出勤例外。普通班表發布也會標示草稿／已核對薪資待更新，已鎖定與簽收歷史不變。
- Migration `202611010004` 已套用；401 項測試通過，包含排休、恢復上班、排休日實際打卡、舊出勤證據保留、人工項目保留、權限及已核對薪資保護。十月正式草稿回滾驗證確認江智明 10/16 排休不再產生缺卡，例外 15→8，13 位計薪員工的所有金額、人工加扣項及特休台帳維持不變。
- 週排班新增獨立「特休」「店內年假」選項。草稿僅儲存安排；發布才建立整日核准請假、同步出勤及薪資草稿。特休沿用法定台帳扣抵，店內年假全薪且不扣特休；員工班表與首頁同步顯示假別，預定工作時數排除整日有薪假。
- 新版班表沿用同一筆核准，不重複扣抵；取消由班表建立的特休時追加撤回與返還紀錄。既有獨立核准請假只精確重用，不會由班表擅自撤回；衝突、出勤證據、特休餘額不足及已核對／鎖定薪資均阻擋發布，失敗保留草稿。
- Migrations `202611010002`、`202611010003` 已套用正式資料庫，型別已重新產生；資料庫流程測試涵蓋發布、重複版本、取消返還、沿用申請、衝突回滾及權限隔離。TypeScript 與 Vercel 正式建置通過，deployment `dpl_BGNjppS6BuM8oheuo2Lng7CCYrZr` 已 Ready 並指向 `hrms.8sots.com.tw`；正式週排班已確認兩項選單均存在。未儲存或發布任何正式測試班表。
- 本機 ESLint 在一般及受限執行環境均未於時限內完成；本機 Turbopack 建置無後續輸出後停止，正式平台建置成功。

## 2026-10-31（已部署）

- 個別員工打卡紀錄同步最新已發布班表：每日顯示班別時段、例假（店休）、休息日（休假）、國定假日與天災處理。沒有打卡的日期依當日安排說明，未排班不會被推定成休假或缺勤。
- 每日明細加入請假、加班與補卡的待審／核准／拒絕／撤回狀態、審核主管及時間；本月休假與假別列出具體日期，點日期可跳至當日。只有已核准且未撤回的假別納入日期摘要，部分時段請假保留原核准時段。
- Read-only migrations `202610310003`、`202610310004` 已套用正式資料庫；新查詢限定具出勤管理權限的當前使用者、同租戶的單一員工及最多 31 日，並排除申請原因與附件。正式資料庫型別已重新產生，397 項測試、TypeScript、1440px／390px 假資料驗證及正式建置通過。Deployment `dpl_Gz75CsNXYDoZdnjMfm6AwsXgyHan` 已 Ready，正式頁已確認班表、例假與排休日期、天災停班及主管核准吃飯補卡的名稱與時間。
- 修正簽名在觸控結束／中斷時拉線到左上角：`pointerup`、`pointercancel` 與失去指標捕捉只結束筆畫，不再追加事件座標；忽略無效、超出面板或零尺寸座標，其他手指不會中斷目前筆畫，並停用簽名區的觸控選取及長按選單。
- 390 項測試、TypeScript 與正式建置通過。Chromium 在 1194×834、834×1194 與 390×844 的假資料全螢幕簽名中重現舊版 `(0,0)` 結尾斜線，並驗證修正版的點按、放開、中斷、失去捕捉、連續觸控及捲動座標。Deployment `dpl_BTbhjJ4bYTZFDJSDr6tAk8k3RVpa` 已 Ready；本機 WebKit 測試引擎啟動失敗，實際平板 PWA 仍待回測。未建立正式簽收或改寫既有簽名。
- 出勤例外的「查看當日出勤」改為原頁開啟視窗，只顯示「當日打卡與系統紀錄」；包含原始打卡、系統餐休與主管核准補卡，沿用出勤頁的同一份呈現。關閉、點背景或按 Esc 回到原例外清單並保留捲動位置及焦點，支援載入、失敗重試與空白紀錄。
- 新讀取動作重新驗證薪資及出勤權限，並將日期限定在該筆薪資來源快照、租戶與員工；僅回傳畫面所需欄位。381 項測試、TypeScript、1440px／390px 假資料視窗驗證及正式建置通過。Deployment `dpl_Ac7Wk6mRi4xEkF5oifCrxNA9czc2` 已 Ready；正式站已實測開啟當日紀錄及 Esc 返回清單，網址保持在薪資頁。
- 薪資明細統一四捨五入到整數元後再加總應發、扣款與實發，涵蓋天災逐日扣薪、人工加扣項與薪資條；人工金額重送與稽核紀錄沿用實際儲存的整數金額，新簽收文字移除小數。
- Migration `202610310002` 已套用正式資料庫，375 項測試、TypeScript 與正式建置通過；Vercel deployment `dpl_AAQy82t8K6MzdtxzPkfdZF2rPU7v` 已 Ready 並指向 `hrms.8sots.com.tw`，正式健康檢查正常。已透過管理頁重新試算 2026-10 草稿，核對 13 位員工的明細加總與應發、扣款、實發全部一致，金額均無小數；未進行核對簽收或發布。
- 天災停班未出勤工資改為每天一筆系統扣項，名稱包含日期；本薪保留原金額，應發與扣款同步增加原不計發金額，實發不變。重新試算會重建系統扣項，撤回停班會移除對應項目，人工調整保留。
- 薪資管理、員工薪資條、列印及領薪簽收使用同一批薪資項目；新格式不再顯示「已從本薪計算排除」。已核對／鎖定薪資與既有簽收副本保留原紀錄，草稿需重新試算才採用新格式。
- Migration `202610310001`；372 項測試通過，含逐日扣項、重算不重複、撤回與簽收快照金額驗證，桌面 1440px 與手機 390px 範例畫面無水平溢出。
- Migration 已套用正式資料庫，Vercel deployment `dpl_7uTFH4c37z3W5npCWbMgDrgs4jMU` 已 Ready 並指向正式網域；正式平台 Turbopack 建置與 TypeScript 通過。沿用專案設定的 `hrms` 根目錄，以暫存快照部署；未自動重算任何正式薪資。

## 2026-10-30（已部署）

- 薪資管理的應發、扣款、實發拆成三行，前兩行金額放大為 20px，實發以 24px 粗體及深綠色強調，標籤亦同步放大；保留即時更新與原金額計算。TypeScript、正式建置與正式畫面確認通過，deployment `dpl_ENHrvSNVKUnyb3shR8x1AhRobeUd` 已 Ready。
- 人工調整刪除改由提交事件立即顯示「刪除中…」、項目底色及進度提示，等待時停用該員工的加減項操作；補上滑鼠懸停、按壓與鍵盤焦點回饋。刪除成功才更新明細與合計，失敗保留項目並恢復按鈕。TypeScript 與正式建置通過，以假資料模擬 8 秒延遲，確認等待畫面即時出現且失敗可恢復操作；deployment `dpl_8GdwBGLHeNAsZWMq3DPhNqPjTGAr` 已 Ready。
- 薪資管理明細的金額統一靠最右側，人工調整的垃圾桶改為「刪」文字按鈕，放在項目名稱前方；保留原刪除權限、局部更新與明確的輔助閱讀標籤。TypeScript 與正式建置通過，deployment `dpl_6PqtWyZ941FLjCAi7aMCzMAvHQsc` 已 Ready，正式畫面已確認。
- 薪資管理、領薪簽收與員工薪資條統一將人工調整排在系統計算項目（含健保）之後，先手動扣項再手動加項，同類保留原順序；金額與計算不變。新簽收快照保存項目來源，既有簽收副本維持原紀錄。Migration `202610300002` 已套用，372 項測試與 TypeScript 通過，正式 deployment `dpl_CKKoMKcwCyLu5FpoVndoCawWGipK` 已 Ready；正式畫面已確認健保、預支薪水、國定假日加項依序顯示。
- 新增可恢復的「計薪名單」設定，排除不需計薪的管理人員並保留帳號及出勤；排除前檢查草稿金額與人工調整，已核對月份需先退回草稿。核對、簽收及後續試算同步排除不計薪人員。Migration `202610300001` 已套用，370 項測試與 TypeScript 通過，正式 deployment `dpl_GD1Fkr8kHHSxpygkiRRJcRumafsK` 已 Ready。
- 完成逐筆核對後進入「領薪簽收」：主管單選員工，顯示完整薪資條，以全螢幕平板面板讓員工本人簽名，勾選已核對且已領取實發金額後確認。
- 薪資逐人簽收、逐人發布；最後一人簽收才鎖定整月。資料庫拒絕跳過簽名直接發布，並保存不可覆寫的簽名、伺服器時間、薪資快照與簽收文字；重試不重複建立紀錄。
- 退回草稿會保留並作廢原簽收版本，重新核對後需重新簽名。主管可查看含作廢版本的簽收歷程；員工僅能查看本人的已簽收副本，原有已發布歷史薪資維持可讀。
- Migration `202610290001` 已套用；正式資料庫型別已重新產生。完整測試 369 項、TypeScript、正式建置與平板／手機假資料操作驗證通過。正式 deployment `dpl_2aQyPhUCmd1JrKpvBpyYGbDRpe5H` 已 Ready；未建立任何正式員工簽收或付款確認。

## 2026-10-29（已部署）

- 薪資「新增調整」與刪除人工調整改為局部更新該員工的明細、應發、扣款、實發及頁尾合計，不再導向頁首；保留其他員工未送出欄位與核對說明。錯誤在原區塊顯示，已儲存但讀取失敗時可重新讀取，避免重複加項。
- 薪資局部更新通過 362 項測試、TypeScript 與正式建置，deployment `dpl_3CzcSBK1ufAkXZQQNWaf58DWMze8` 已 Ready。使用本機假資料實測新增前後捲動位置皆為 812px，並驗證刪除合計、未送出輸入與失敗後表單保留；正式薪資未加入測試項目。
- 個別員工每月打卡明細、員工出勤頁及出勤日明細加入「主管核准補卡」，依更正時間排序並顯示原因及核准時間；同一打卡項目採最後核准版本，對應原始打卡顯示已有核准補卡的提示。
- 每月打卡天數與筆數納入核准補卡；待審、拒絕申請不加入打卡時間軸，原始證據與出勤計算方式維持不變。
- 完整測試 356 項、TypeScript 及 Vercel 正式建置通過。Production deployment `dpl_56VYEdpsN7DUF3WMSFL4zDvj4Kw7` 已 Ready，正式站以實際補卡驗證月明細、出勤日頁與 390px 手機排版。

## 2026-10-03（已部署）

- 員工申請頁顯示當期法定特休剩餘天數、到職週年日前一日的截止日，以及各批次法定取得、核准扣抵、人工調整和申請明細；待審申請另外列示，不預先扣除。
- 管理後台新增「員工特休」清單及逐人台帳。具申請審核權限的主管與具員工管理權限的人事可查看核准後的特休扣抵，員工管理權限不因此取得申請核准權限。
- Migration `202610030002` 已套用正式資料庫，補齊人事對法定特休餘額與核准紀錄的唯讀權限。Vercel production deployment `dpl_CnJXb5hbU6BAGtR6HNiqvrY6smhH` 已 Ready，正式健康檢查和管理頁路由回應正常。

## 2026-09-28

- 主管後台新增「員工休息到時提醒」獨立權限與裝置推播設定。上午、下午及午休結束自動接續的吃飯休息滿 30 分鐘，通知已獲授權並啟用推播的主管；吃飯免打結束卡，午休仍需打結束卡。
- 到時通知沿用每分鐘排程、租約與每裝置送達紀錄；提前中斷、作廢或過期的休息不推播，發送時核對主管當下權限、租戶及帳號狀態。

- 排班管理週一至週五可手動選擇假日班，支援連假與補休，即使假日行事曆未設定也可儲存及發布；週一仍預設例假（店休）。
- 午休及午休結束自動接續吃飯依實際發布的班次判斷：假日班維持上午、下午吃飯各自開始，平日兩段班沿用午休流程。

## 2026-09-23

- 既有排班草稿若週一尚無安排，補上「店休」預設；從已發布班表建立新版草稿時，缺少週一安排也會預設店休，已指定班次或休假不受影響。Migration `046` 已套用 production。
- 新建週班表的週一預設記錄為「店休」；管理員可改選平日班、未排班或休假，員工月曆分別顯示店休與個人休假。Migration `045` 支援店休狀態與週一臨時開店。
- 排班管理新增明確的「休假」選項，與「未排班」分開儲存；員工月曆與週檢視顯示休假，休假日不計入應出勤或時薪薪資所需的出勤日，已發布休假日也不可再提出請假申請。Migration `044` 已套用 production。
- 登入頁新增加入主畫面提示；支援安裝事件的瀏覽器可直接安裝，iOS 與其他瀏覽器顯示對應操作說明，已安裝時不顯示。補齊 192px PWA 圖示。
- 請假申請選擇日期後預設「整日」；可切換「指定時間」申請當日部分時段。整日以所選日期的完整區間送審，額度依生效的標準工時扣抵，跨午夜班段也算在整日內。
- 員工首頁 LED 時鐘亮燈由金黃調整為白色，維持未亮筆畫隱藏。
- 員工首頁 LED 時鐘改用高對比暖金色亮燈，未亮的筆畫不再顯示灰色輪廓。
- 員工首頁即時時鐘改用七段式 LED 數字顯示，保留秒數、伺服器校時與手機滿寬置中排版。
- 員工首頁時鐘改為滿寬置中、顯示秒數並持續更新；定期以伺服器時間校正，無法連線時明確標示裝置時間。
- 員工班表月曆改為週日第一欄，跨月日期與週末標題同步調整。
- 員工「我的班表」新增整月月曆與週檢視切換；月曆可切換月份、點選日期查看完整班段及午休資訊，手機版以七欄緊湊顯示已發布班次。
- 員工首頁移除僅供開發參考的「功能進度」卡片，今日班表在桌面版改為橫跨整列顯示。
- 手機員工導覽收斂為首頁、班表、出勤、申請與「更多」五個入口；薪資單、通知、管理後台與登出移入「更多」，保留未讀通知提示及清楚的點按區。
- 平日兩段班新增上班、開始午休、結束午休、下班四步打卡提示；連續班維持上下班兩步，班表與出勤紀錄顯示午休時段。
- Production migrations `041`、`042` 已套用；`042` 限制已發布班次的額外打卡。191 項測試、TypeScript、ESLint 與 production build 通過。
- Vercel production deployment `dpl_4HwRgqxsLQ8ZT3UBuo5ExmfgLThe` 已 Ready 並切換至 `hrms.8sots.com.tw`；正式登入頁與健康檢查回應正常。

## 2026-09-22（已於 2026-09-23 套用 production）

- 新增 Migration `041` 修正跨模組資料一致性：跨午夜下班卡延續原工作日，出勤日依各自日期選用並保存生效規則版本。
- 補卡只填補缺少的同類事件；完整班段之外的補卡保留為 evidence 並標記未配對異常，不再靜默取代其他班段。
- 特殊營業日有已發布個人班表時可提出請假，解決週末補班與國定假日排班無法請假的衝突。
- 時薪員工若排班或打卡日期尚未納入薪資來源的出勤快照，禁止核對及鎖定薪資。
- 新增 PGlite 整合測試覆蓋上述四項流程；Migration `041` 後於 2026-09-23 套用 production。

## 2026-09-21

- 新增員工封存／恢復流程：封存會改為離職、停用登入與 tenant membership，並從一般員工及排班名單隱藏；所有歷史紀錄保留。
- 員工管理新增「現有員工／已封存／全部」檢視與封存數量；封存員工只能先恢復後再修改資料或帳號。
- 僅允許永久刪除完全沒有排班、打卡、出勤、申請、薪資、投保、特休或主管關聯的誤建員工，且需再次輸入員工編號確認；自我刪除與具管理角色帳號均會阻擋。
- Migration `036` 已套用 production，封存、恢復與永久刪除皆寫入稽核紀錄。
- 新增週年制法定特休台帳：依到職日於滿 6 個月及每個週年自動取得法定天數，保留取得批次、使用、調整與到期結清狀態。
- 管理員可在 `/admin/settings` 設定特休生效日與一天換算分鐘；法定級距版本化保存，特休給薪比例固定 100%，不再以人工年度額度覆寫。
- 員工 `/requests` 顯示特休可用、已核准、待審與批次到期日；管理員 `/admin/requests` 可查看全員餘額並同步，餘額不足時資料庫會拒絕核准。
- Migration `035` 已套用 production，24 個測試檔／163 項 Vitest、TypeScript、ESLint、Next.js production build 與正式站桌面／手機公開 E2E 全數通過。
- 全站提升桌面與手機字級：一般段落 15px、表單輸入 16px、輔助小字 14px、表格內容 15px，涵蓋登入、員工工作台、出勤、申請、排班、薪資與管理後台。
- 新增管理後台 `/admin/account`「帳號安全」頁，所有具管理權限的帳號皆可在重新驗證目前密碼後變更自己的密碼。
- 密碼變更成功後撤銷所有登入工作階段並導回登入頁；密碼內容不寫入業務資料庫或稽核紀錄。
- 新增 Migration `032` 與 `auth.password_changed` 稽核事件；正式資料庫已套用。
- 21 個測試檔／153 項 Vitest、TypeScript、ESLint 與 Next.js production build 全數通過。

## 2026-08-27

- 已核准補卡現在會取代超出排班班段數的同類原始打卡，不再被異常連點排除於計算之外。
- 實際工時限制在各排班班段內，避免班外打卡將非排班時數誤計為工時。
- 新增 30 秒打卡冷卻時間，保留相同冪等鍵的安全重試並阻止快速連點產生交替紀錄。
- 依海之星政策限制單筆加班申請最多 8 小時；跨日可申請，但以前後端與資料庫共同檢查總時數。
- 依海之星排休政策限制請假僅能涵蓋週二至週五，並禁止國定／公司假日；週一固定公休且週末不可排休。
- 請假表單改為單一日期搭配當日開始／結束時間；多日請假必須分筆申請，資料庫同時禁止跨日請假。
- 依行政院人事行政總處官方資料匯入海之星 2026 年 22 筆具名稱的國定假日／補假，保留來源與匯入稽核紀錄。
- 新增請假／加班時段重疊防呆；待審與已核准申請會保留時段，已撤回或已拒絕則可重新申請，並以員工層級交易鎖避免併發重複送單。
- 需要證明的假別（目前病假）可先送件及後補附件，但沒有附件前不可核准；管理端會顯示「待補證明」，仍可拒絕申請。Migration `027` 已套用 production。
- 第二階段薪資草稿基礎上線：有效日員工月薪、月結週期、出勤來源快照、草稿重算、人工加減項、核對與鎖定、員工端已鎖定薪資單及列印／存成 PDF。未設定的扣薪、保險及稅務規則不自動套用；Migration `028` 已套用 production。

本檔只記錄實際完成的變更，不將規劃中的產品功能列為 Added。

## 2026-08-26

### Production

- Supabase production migration history 已確認 `017`，並受控套用 `018` Holiday Calendar、`019` Attendance Rule Management、`020` Work Request Proofs。
- Production 驗證 `017`–`020` 四筆 migration history、三條 `work_request_proofs_*` Storage policies、private proof bucket 與對應 tables/RPC 均存在。
- 透過正式 `/admin/attendance-rules` 建立 Rule Set V2：遲到與早退寬限皆為 0 分鐘，自 2026-08-26 生效；確認 audit log 具有 actor。
- 確認 `hs001` Employee、登入帳號與 tenant membership 均為 active 且已連結。
- Vercel production deployment `dpl_4meiC5kERxFi9Bc4Hf4wAnNGrG7o` Ready，並 alias 至 `hrms.8sots.com.tw`；`/admin/holidays`、`/admin/attendance-rules`、`/admin/requests`、`/admin/attendance`、`/requests` smoke test 無 console error。

### Changed

- 員工 `/attendance` 改為以工作日整合每日出勤結果與同日原始打卡，免除跨區塊比對；補打卡表單改由頁首右側按鈕開啟 drawer，手機版採上下排列與滿寬操作介面。
- 員工 Workspace 手機底部導覽新增明確「登出」按鈕，並修正平板側欄登出圖示被 responsive CSS 隱藏的問題。

### Validation

- 本機 17 個測試檔／130 項 Vitest、TypeScript、ESLint 與 Next.js 16.3.2 production build 全數通過。

## 2026-08-25

### Added

- 新增員工 `/requests` 請假／加班申請與最近 50 筆狀態紀錄；未連結 Employee 的帳號顯示受保護空狀態。
- 新增管理員 `/admin/requests` 待審優先列表、核准／拒絕與審核備註；新增 ADR-022 記錄 additive Request/Decision 決策。
- 新增管理員 `/admin/attendance/[dayId]` 出勤日明細：班段排班／有效打卡時間、實際分鐘、遲到早退、異常、原始 GPS evidence 與當日補卡申請。
- 新增 Supabase email/password 登入頁、表單 validation 與安全的站內 `next` redirect。
- 新增登入／登出 Server Actions、PKCE Auth callback 與 Next.js Proxy session refresh。
- 首頁改為需要有效 session，並顯示真實使用者 email、顯示名稱及第一筆 active tenant membership。
- 新增 Auth validation、redirect 與 user display name tests。
- 新增自訂帳號驗證及 `{username}@auth.8sots.com.tw` 內部 Supabase identifier 映射。
- 新增 ADR-013，記錄自訂帳號與 Supabase Auth 的整合方式。
- 建立首位 production 管理員 `admin`、`8sots` tenant、active membership、`platform_admin` role、`platform.admin` permission 與 bootstrap audit record。
- 新增 `202608250003_platform_admin_permission.sql`，將全域管理員 permission reference data 納入版本控制。
- 已在 Supabase production migration history 確認 `202608250003 platform_admin_permission` 套用成功。
- 新增管理後台與員工列表、搜尋、新增及編輯頁面。
- 新增員工資料 Zod validation、狀態標籤與 11 項相關 unit/contract tests。
- 新增 ADR-014，記錄 permission-checked audited employee RPC 架構。
- 新增完整 Employee Master：身分證、生日、性別、地址、照片、緊急聯絡人、部門、職位、主管、任職類型、離職日期與試用期。
- 新增 ADR-015，記錄 Employee Master 正規化、PII 加密、私人照片與 tenant timezone 生效日。
- 新增員工登入帳號管理：建立自訂帳號、重設密碼、停用及恢復登入。
- 新增 ADR-016，記錄 server-only Auth Admin boundary、Employee/Auth link、跨系統補償與自我停用防護。
- 新增 `supabase/tests/cross_tenant_rls.sql` 與執行 runbook，提供 rollback-only 第二 tenant 安全 fixture。
- 從 Supabase production schema 產生完整 `lib/database.types.ts`，涵蓋 tables、Employee Master view、RPCs、enums 與 relationships。
- 新增 application `Database` overlay，僅修正 generator 無法表達的 Employee Master nullable PostgreSQL function arguments。
- 新增 migration-to-types drift tests，並加入 `npm run db:types` 再生指令。
- 新增 tenant-wide Shift、ordered Shift Segment、Schedule Version 與 Schedule Assignment foundation。
- 新增海之星正式平日班（10:00–14:00、16:00–21:00）與假日班（10:00–21:00）。
- 新增 `supabase/tests/schedule_foundation.sql`，以 rollback-only production test 驗證工時、跨日、重疊、跨租戶、發布與 immutable history。
- 新增 ADR-017，記錄版本化班表與已發布班別／指派不可變決策。
- 新增管理後台週排班頁：週切換、版本摘要、員工七日班別表格、建立／複製草稿、儲存與發布。
- 新增 `lib/schedules.ts` 日期、跨日時間顯示與 assignment 表單 parser，以及 7 項 unit tests。
- 新增員工端 `/my-schedule` 週班表、週切換、班段／週工時、未排班與未連結員工空狀態。
- 新增共用員工 Workspace Shell 與 published schedule server data service；首頁今日班表與本月排班時數改讀真實資料。
- 新增 ADR-018，記錄員工只能讀自己的已發布班表。
- 新增 GPS 原始上／下班打卡、每次定位同意、伺服器正式時間、定位精度提示與明確未設定店址圍欄狀態。
- 新增員工 `/attendance` 個人打卡紀錄與管理員 `/admin/attendance` tenant 原始證據唯讀頁。
- 新增 ADR-019，記錄 server-authoritative、append-only、idempotent Punch evidence 決策。
- 新增版本化 Attendance Calculation Run、Day、Segment、Exception 與 Rule Set V1。
- 新增員工補打卡申請、管理員核准／拒絕及核准後重算流程；原始 Punch 與舊計算批次均不覆寫。
- 新增 ADR-020，記錄版本化出勤快照與 additive correction 決策。
- Attendance／Correction UI 已由 GitHub code commit `c4dfff0` 部署至 Vercel production；正式網域員工補卡保護狀態、管理員日期範圍計算、異常列表與更正審核區塊 smoke test 通過，browser console 無 error／warning。

### Changed

- 補卡核准若晚於最新 Attendance Calculation Run，管理頁會持續顯示需要重新計算，並將受影響日期自動帶入計算表單；重新計算建立新快照，不覆寫舊 Run。
- Vercel Functions 由平台預設 region 明確改為 Tokyo `hnd1`，與 Tokyo Supabase 同區，移除動態頁面查詢資料庫的跨太平洋固定延遲；靜態資產 CDN 行為不變。
- 第二階段導覽效能優化：Proxy 由遠端 `getUser()` 改為 JWT `getClaims()`；一般／管理頁共用單一 workspace bootstrap；個人班表由版本、指派、班別與班段的多段查詢改為一個 aggregate RPC；出勤頁由 Punch、Day、Correction、Decision 多段查詢改為一個 aggregate RPC。公開 JSON API 無 breaking change。
- 優化動態頁面切換：新增 employee/admin `loading.tsx` 與高可讀性載入狀態，使動態 route 可部分預取並立即回應；session、membership、管理權限及 Auth-linked Employee lookup 改為 request-scoped React cache 去重，三項權限 RPC 改為平行執行。Vercel production commit `3c0f9af` 已 Ready；無 Database Migration、API 或 breaking change。
- 提高手機版全站可讀性：內文與輔助資訊以 15–16px 為主要下限，重要出勤資料提高至 17–18px，表單維持至少 16px 並放大按鈕、導覽與點擊區域；新增 mobile typography regression test。Vercel production commit `2b0804f` 已 Ready，正式頁面確認載入新版 CSS 且無 browser error。
- 管理後台週排班在沒有草稿但已有發布版本時，改為顯示完整唯讀員工 × 七日班表，並保留「建立新版草稿」入口；Vercel production commit `17a50ae` 已 Ready，正式頁面載入無 browser error。
- 未登入存取 `/` 現在會 `307` 導向 `/login`；已登入存取 `/login` 會導向 `/`。
- 專案文件同步為已完成 Supabase migrations、Vercel environment/custom domain 的實際狀態。
- 登入欄位由 Email 改為 3–32 位英數／底線帳號；密碼規則改為 6–64 位英數混合。
- 修正 Vercel Supabase environment variables 的空值與被截短 publishable key，重新部署 production。
- 員工首頁移除代表性班表、GPS、出勤與休假假資料；尚未上線的功能改為 disabled／明確狀態。

### Database

- 新增並套用 `202608250016_request_center.sql`：`leave_types`、`work_requests`、`work_request_decisions`、兩個 enums、`request.manage`、RLS、最小 SELECT grants、audited create/decide RPC，並將 workspace bootstrap 擴充為四項管理權限。為 additive schema，無既有資料 breaking change。
- 新增並套用 `202608250015_navigation_performance_rpcs.sql`：新增 authenticated-only `get_current_workspace_context`、`get_my_published_schedule`、`get_my_attendance_overview` 三個 identity-bound aggregate read RPC；不新增 table、不修改既有資料，無 schema breaking change。
- 新增 idempotent reference-data migration `202608250003_platform_admin_permission.sql`；無 table/schema breaking change。
- Production 已建立 `8sots` tenant、管理員 membership/RBAC 關聯及 audit record；不將環境特定 Auth user UUID 寫入 migration。
- 新增並套用 `202608250004_employee_management.sql`：Employee table、`employee_status`、`employee.manage` permission、permission evaluator、audited create/update RPC 與 tenant RLS。
- Employee table 僅授予 authenticated SELECT；新增／修改只能執行明確 grant 的 permission-checked RPC，無 delete 或直接 client write。
- 新增並套用 forward-fix `202608250005_employee_auth_link_unique_fix.sql`，允許多位尚未連結 Auth User 的員工，同時維持非空 `auth_user_id` 的 tenant 內唯一性。
- 新增 `202608250006_employee_master_details.sql`：Department、Position、Employee Profile/Contact、effective-dated Employment Record、完整 Employee Master RPC、RLS、audit 與私人 `employee-photos` bucket。
- 新增 forward-fix `202608250007_employment_effective_date_timezone_fix.sql`，任職異動依 tenant timezone 產生生效日，避免 UTC 日期邊界建立無效區間。
- Supabase production migration history 已確認 `202608250006` 與 `202608250007` 套用成功。
- 新增並套用 `202608250008_employee_auth_accounts.sql`：`employee_auth_accounts`、Auth link、active membership 同步、帳號狀態／密碼重設 audited RPC 與最小 SELECT grant。
- 新增並套用 forward-fix `202608250009_prevent_self_account_suspension.sql`：database RPC 拒絕操作者停用或變更自己的帳號狀態。
- 新增並套用 `202608250010_schedule_foundation.sql`：`shifts`、`shift_segments`、`schedule_versions`、`schedule_assignments`、`schedule_version_status`、`schedule.manage`、tenant RLS、composite tenant FKs、immutable triggers 與 audited RPC。
- 新增 environment seed `8sots_schedule_templates.sql`；正式資料為 `WEEKDAY_SPLIT` 540 分鐘與 `HOLIDAY_CONTINUOUS` 660 分鐘。
- 新增並套用 `202608250011_schedule_batch_save.sql`：同期間單一 draft index、published → draft assignment copy 與 `save_schedule_assignments` 原子批次 RPC。
- 新增並套用 `202608250012_employee_schedule_visibility.sql`：一般員工只能 SELECT 自己的 published schedule assignments，`schedule.manage` 管理員保留 tenant-scoped 管理讀取；無 schema 或資料 breaking change。
- 新增並套用 `202608250013_punch_foundation.sql`：Punch enums、append-only `punch_records`、`attendance.manage`、本人／管理員 RLS、immutable trigger 與 audited/idempotent `record_gps_punch` RPC。新增 schema，不破壞既有資料。
- 新增並套用 `202608250014_attendance_calculation_and_corrections.sql`：7 個 Attendance／Correction tables、3 個 enums、Rule V1 seed、RLS、最小 grants 與 `calculate_attendance`／`request_punch_correction`／`decide_punch_correction` RPC。新增 schema，無既有資料 breaking change。

### API

- 新增內部 `create_work_request`／`decide_work_request` RPC 與對應 Server Actions；既有公開 JSON API 無變更或 breaking change。
- 新增三個內部 Supabase read RPC；既有公開 JSON API 無變更或 breaking change。
- 新增 `GET /auth/callback`；既有 JSON API contract 無 breaking change。
- 新增員工管理 Server Actions 與 database RPC；既有 JSON API 無變更。
- Employee Server Action/RPC contract 擴充為完整 Employee Master；舊的內部簡版表單 contract 被取代，公開 JSON API 無 breaking change。
- 新增內部 Employee Account Server Actions；既有公開 JSON API 無新增、變更或 breaking change。
- 新增內部 Schedule database RPC：班別 upsert、建立草稿、指派員工班別及發布；尚未建立 UI，既有公開 JSON API 無 breaking change。
- 新增 `/admin/schedules` Server Actions：建立草稿、整週儲存與發布；既有公開 JSON API 無 breaking change。
- 新增 server-rendered `GET /my-schedule` 與首頁 published schedule read；既有公開 JSON API 無變更。
- 新增內部 GPS Punch Server Action、`record_gps_punch` database RPC 與 server-rendered `/attendance`、`/admin/attendance`；既有公開 JSON API 無 breaking change。
- `/attendance` 新增 Correction Server Action；`/admin/attendance` 新增 Calculate／Decision Server Actions。皆為內部 POST boundary，公開 JSON API 無 breaking change。

### Breaking Changes

- 首頁不再允許匿名瀏覽；這是預期的 authentication boundary 變更。
- 登入識別由 Email 改為自訂帳號；原 Email 不能直接填入新登入欄位。

### Validation

- ESLint、TypeScript、100 個 Vitest tests 與包含 `/requests`、`/admin/requests` 的 Next.js production build 通過。Vercel commit `1f46dc1` 已 Ready；正式 `/admin/requests` 以 `request.manage` 成功顯示 0 筆待審，驗證 migration、workspace 權限與申請查詢生效。未建立永久測試員工／申請資料。
- ESLint、TypeScript、95 個 Vitest tests 與包含 `/admin/attendance/[dayId]` 的 Next.js production build 通過；本次沒有 Database Migration、公開 API 或 Breaking Change。
- ESLint、TypeScript、94 個 Vitest tests 與 Next.js production build 通過；migration history 已顯示 `202608250015 navigation_performance_rpcs`。Vercel production commit `9982787` 為 Ready，Deployment Resources 確認動態 routes 均部署於 `HND1`，正式網址登入 smoke test 與主要頁面 `200` 通過。
- 本機 production HTTP smoke test：`/` 回傳 `307` 至 `/login`、`/login` 回傳 `200`、`/api/health` 回傳 `200`。
- Production `admin` 登入、tenant 顯示、登出與 RBAC bootstrap 查詢通過；跨租戶負向 RLS 測試仍未完成。
- ESLint、TypeScript、51 個 Vitest tests 與 Next.js production build 通過。
- Production 管理後台列表／表單 render、console、migration history 與 transaction-scoped create/update/rollback 驗證通過；沒有留下測試員工資料。
- 完整 Employee Master production transaction 新增／修改／查詢／rollback 通過；測試後 `MASTER_TMP` 為 0 筆，私人照片 bucket 設定正確，正式新增頁全欄位 render 且 browser console 無錯誤。
- Employee Account production E2E 通過：建立帳號、重設密碼、停用、恢復及 UI 狀態皆成功，browser console 無錯誤；測試 Auth User、Employee、Account、Department、Position 與相關 audit 已清除，五項殘留計數皆為 0。
- Database transaction 驗證 Auth link、membership、password-reset audit 與 database-level self-suspension rejection，測試 transaction 已 rollback。
- Supabase production 跨租戶 integration test 六項斷言全數通過：同租戶可讀、跨租戶 Tenant/Employee 不可讀、authenticated client 不可寫、anon 不可讀、跨租戶 RPC 與 composite foreign key 均被阻擋。
- 跨租戶測試使用 transaction-scoped fixture 並執行 `ROLLBACK`；獨立清理查詢確認 Tenant、Company、Employee 殘留皆為 0。
- ESLint、TypeScript 與 53 個 Vitest tests 通過；本次只有測試與文件變更，不含 Database Migration、公開 API 或 Breaking Change。
- Server session 與 server-only Auth Admin clients 已改用 `Database` generic；Employee Master／Account domain types 改由 generated types 衍生。
- ESLint、TypeScript、56 個 Vitest tests 與 Next.js production build 通過；typed data boundary 變更不包含 Database Migration、公開 API 或 Breaking Change。
- `202608250010` 先在 production 完整 transaction/rollback 驗證，再正式套用並記錄 migration history。
- 排班 production integration test 8 項全數通過；確認正式班別為 540／660 分鐘，測試 Shift、Tenant、Employee fixture 殘留皆為 0。
- ESLint、TypeScript、61 個 Vitest tests 與 Next.js production build 通過。
- `202608250011` production transaction/rollback、正式套用、RPC/index/migration history 與 fixture cleanup 驗證通過。
- 排班 production integration test 擴充為 published version clone 與 batch assignment save；所有 assertion 通過並 rollback。
- ESLint、TypeScript、68 個 Vitest tests 與包含 `/admin/schedules` 的 Next.js production build 通過。
- Production `/admin/schedules` 以管理員 session 成功載入；班別、在職員工及週期資料正常，console 無 warning/error。390px viewport 導覽可見、摘要為雙欄且頁面沒有水平溢出。
- `202608250012` 已套用 Supabase production；catalog 驗證新 policy、舊 policy 移除與 migration history 三項皆為 `true`。
- Employee Schedule RLS rollback-only production test 三項全數通過：本人 published 可讀、他人 published 與本人 draft 不可讀；測試 Auth／Membership／Employee／Schedule fixtures 全部 rollback。
- ESLint、TypeScript、73 個 Vitest tests 與包含 `/my-schedule` 的 Next.js production build 通過。
- Vercel production deployment `55bf792` 為 Ready；`hrms.8sots.com.tw/` 與 `/my-schedule` 使用既有管理員 session 載入成功，真實 tenant、disabled 未上線功能及未連結 Employee 空狀態正確。
- `202608250013` 先完整 transaction/rollback 驗證，再正式套用並寫入 migration history；Punch rollback-only production test 四項皆為 `true`，測試 Auth／Employee／Punch fixtures 殘留均為 0。
- ESLint、TypeScript、81 個 Vitest tests 與包含 `/attendance`、`/admin/attendance` 的 Next.js production build 通過。
- GitHub commit `5ffa76b` 首次自動部署因單一 blob 的 UTF-8 傳輸錯誤失敗；forward-fix `22c4681` 還原原始 UTF-8 內容後，Vercel production deployment 為 Ready。
- `hrms.8sots.com.tw/`、`/attendance`、`/admin/attendance` 使用既有登入 session smoke test 通過；管理員未連結 Employee 時正確顯示不可打卡／空紀錄狀態。
- `202608250014` 先通過完整 transaction/rollback，再正式套用並記錄 migration history；Attendance integration test 四項全為 `true`，Auth／Employee／Run fixtures 殘留均為 0。
- ESLint、TypeScript、86 個 Vitest tests 與 Next.js production build 通過。

## 2026-08-24

### Added

- 建立 Build 0 的 `PROJECT_CONTEXT.md`、`ARCHITECTURE.md`、`ADR.md`、`CHANGELOG.md` 與 `NEXT_STEPS.md`。
- 記錄初始產品邊界、核心業務約束、模組界線及八項架構決策。
- 建立 Next.js 16、React 19、TypeScript strict、ESLint 與 Vitest 專案骨架。
- 建立 responsive 員工今日工作台、行動版導覽與 PWA manifest。
- 建立 Supabase SSR server client、環境變數範本及 13 項通過的 unit/contract tests。
- 初始化本機 Git repository，預設分支為 `main`。
- 將 Build 1 專案同步至 `shxck888/8sots` repository 的 `hrms/` 目錄。
- 新增 Data API grants migration 與相關安全 contract tests。
- 記錄 Supabase production project primary region 為 Tokyo。

### Changed

- 技術選型由待決更新為 Next.js App Router、Supabase Auth/JS/SSR、Zod 與 SQL migrations（無 ORM）。

### Database

- 新增 `202608240001_foundation.sql`，定義 Tenant、Membership、Company、Location、Role、Permission、Scope 與 Audit Log 基礎結構。
- Migration 啟用 tenant RLS read policies、composite tenant foreign keys，並刻意不授予 authenticated client 寫入 policy。
- Migration 尚未套用至 Supabase project，因此遠端資料庫目前沒有可驗證變更。
- 新增 `202608240002_data_api_grants.sql`：撤銷 anon/authenticated 預設表權限，只授予 authenticated tenant/RBAC 必要表 SELECT；Audit Log 不開放 client access。

### API

- 新增 `GET /api/health`。
- 新增 `GET /api/v1/me`；未登入回傳 `401`，Supabase 未設定回傳 `503`。

### Breaking Changes

- 無。

### Validation

- TypeScript、ESLint、16 個 Vitest tests 與 Next.js production build 通過。
- Local smoke test：首頁 `200`、health `200`、未設定 Supabase 的 me endpoint `503`（符合預期）。
# 2026-09-21

- Added effective-dated workplace/geofence and payroll-cycle administration.
- Fixed payroll calculation against Employee Master, deduplicated attendance snapshots, preserved manual adjustments, and added monthly/hourly compensation versions.
- Added explicit payroll review, immutable lock enforcement, payslip history and non-recursive employee payroll RLS.
- Added permission-aware administration navigation, audited settings, a database-backed audit viewer and submission rate limits.
- Added production response security headers and raised Server Action body limit to 6 MB for the existing 5 MB proof upload contract.
- Added PGlite integration coverage that applies all migrations and executes geofence, payroll, RLS, audit and rate-limit workflows.
# 2026-09-21

- 新增站內通知中心：申請、補打卡、班表與薪資發布事件自動通知，支援單筆與全部已讀。
- 新增版本化法定薪資規則、員工投保／扣繳資料與假別給薪比例。
- 薪資草稿會自動帶入已核准的請假、加班、勞保、就保、健保、勞退自提與所得稅扣繳，缺少設定時阻擋核對。
- 新增 Playwright 桌機與手機 E2E，涵蓋公開、管理員、員工與可選的拋棄式申請流程。
# 2026-09-23

- 修正到職日改正後舊特休批次仍計入餘額的問題；保留歷史批次供稽核，但僅計入與目前到職日相符的批次。
- 到職日再修正時可建立同年資的新批次；若舊批次已有核准請假或人工調整，先阻擋修改並提示核對特休台帳。
- 管理員可在原始打卡紀錄多選刪除，需填寫原因並再次確認；權限僅授予平台管理員。
- 刪除採可稽核的作廢方式，原始證據和舊出勤快照保留，作廢打卡從員工紀錄與後續出勤計算排除。
- 出勤管理顯示受作廢影響而需要重算的日期，並加入權限、批次刪除、快照與重算的資料庫整合測試。
