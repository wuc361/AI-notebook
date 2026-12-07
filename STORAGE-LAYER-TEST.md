# 第一階段儲存層測試

此階段新增獨立的 IndexedDB 與 Google Drive 儲存模組，並提供 `storage-test.html` 驗證頁。正式 `index.html` 尚未接入此模組，因此不會改變目前正式網站的儲存行為。

## 本機 IndexedDB
- 使用獨立資料庫 `shifen-personal-storage`，以 owner 欄位隔離訪客與不同帳戶。
- 支援 JSON 狀態、Blob 附件的保存、讀取、列舉與刪除。
- 不把 Google OAuth token 寫入 IndexedDB 或 localStorage。

## Google Drive
- 使用既有 OAuth Client ID 與 `drive.file` scope。
- 在使用者自己的 Drive 建立「拾分 AI-notebook」資料夾。
- 支援 `personal-data.json` 建立／更新／讀取，以及附件上傳／下載／刪除。
- Access token 由呼叫端提供；模組不持久化 token。

## 測試
合併並部署後，開啟 `https://wuc361.github.io/AI-notebook/storage-test.html`：
1. 執行本機 IndexedDB 寫入與讀取測試。
2. 選擇性授權自己的 Google Drive。
3. 執行 JSON 狀態檔與 TXT 附件的寫入／讀取測試。
4. 測試產生的 Drive 檔案會保留供使用者檢查或自行刪除。

注意：GitHub Pages 目前只在 main 分支部署；此測試頁在 PR 合併前不會出現在正式網址。這一階段只是儲存元件驗證，尚未切換正式 app 的資料來源。下一階段才會把正式資料模型接到 IndexedDB／Drive，加入離線佇列、同步版本與衝突處理。