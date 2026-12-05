# 拾分｜Cloudflare R2 題目圖片與 PDF 雲端儲存設定

本專案使用 Cloudflare Worker 作為檔案 API，R2 bucket 保持**私有**，不開啟 Public Development URL，也不需要把 R2 Access Key 放進網頁。網站會以 Google 登入取得 Firebase ID token，Worker 驗證使用者 UID 後，只允許存取該 UID 自己的檔案。

## 一、建立 R2 bucket

1. 登入 Cloudflare Dashboard。
2. 開啟 **Storage & databases → R2 object storage**。
3. 選擇 **Create bucket**。
4. Bucket name 輸入：`shifen-notebook-files`。
5. 建立後保持預設私有狀態；**不要啟用 Public Development URL，也不要建立公開網域**。

## 二、將 R2 綁定到現有 Worker

1. Cloudflare Dashboard → **Workers & Pages** → 開啟現有 Worker：`ai-tutor`。
2. 進入 **Settings → Bindings**（部分介面會顯示在 Settings → Variables and Secrets）。
3. 新增 **R2 bucket binding**：
   - Variable name：`SHIFEN_FILES`
   - R2 bucket：`shifen-notebook-files`
4. 儲存。

## 三、設定 Firebase 專案 ID

在同一個 Worker 的 **Settings → Variables and Secrets** 新增文字變數：

- Variable name：`FIREBASE_PROJECT_ID`
- Value：`shifen-notebook`

保留原本已設定的 Secrets，不要刪除或更改：

- `GEMINI_API_KEY`
- `APP_TOKEN`

`APP_TOKEN` 必須與「拾分」網站設定頁內的 AI 存取碼相同。Firebase ID token 會由網站在 Google 登入後自動提供，不需要手動複製。

## 四、部署最新 Worker 程式

1. 開啟 GitHub 專案：<https://github.com/wuc361/AI-notebook/blob/main/worker/index.js>。
2. 複製整份最新程式碼。
3. 回到 Cloudflare → Workers & Pages → `ai-tutor` → **Edit code**。
4. 完整取代舊程式碼，按 **Deploy**。
5. 確認 Worker 已部署成功。

注意：GitHub 更新不會自動更新目前手動部署的 Cloudflare Worker；這一步必須在 Cloudflare 完成。

## 五、網站端設定與測試

1. 開啟 <https://wuc361.github.io/AI-notebook/>。
2. 使用原本的 Google 帳號登入。
3. 到「備份與設定」確認 AI Worker 網址與 AI 存取碼已填妥（檔案 API 共用同一個 Worker 與存取碼）。
4. 新增一道錯題，上傳 JPG、PNG、WebP 或 PDF，按「儲存錯題」。
5. 等待雲端同步完成，再用另一台裝置登入相同 Google 帳號，確認照片/PDF 可以顯示。

## 六、舊照片遷移

- 如果舊手機／電腦的瀏覽器 localStorage 還保留原始題目照片，重新登入後網站會把本機照片補傳到 R2，即使 Firestore 已經有同一筆錯題文字也會嘗試遷移。
- 請先在原本存有照片的裝置登入，等待同步完成，再到另一台裝置確認照片能正常顯示。
- **確認前不要清除舊裝置的瀏覽器資料，也不要移除網站資料。**
- 若照片曾經只存在已清除的瀏覽器資料中，雲端沒有舊照片副本，便無法從 Firestore 還原原始圖片。

## 七、檔案與費用說明

- 每個檔案上限 8 MB；支援 JPG、PNG、WebP 與 PDF。
- R2 bucket 為私有，讀取、上傳與刪除均經過 Worker 驗證 Google 使用者身分及 UID。
- Cloudflare R2 有免費用量額度，但超過免費額度仍可能產生費用；目前官方列出的免費額度包含每月 10 GB-month 儲存、每月 100 萬次 Class A 操作與 1,000 萬次 Class B 操作，網際網路資料傳出免費。請以 Cloudflare 當下價格頁為準。
- 本設定不需要 Firebase Storage，因此不需要為 Firebase Storage 啟用 Blaze 帳務。
