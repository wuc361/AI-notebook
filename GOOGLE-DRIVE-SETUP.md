# 拾分｜Google Drive 照片與 PDF 儲存

## 使用方式

1. 在 Google Cloud Console 選取 Firebase 專案對應的 Cloud 專案（shifen-notebook）。
2. APIs & Services → Library → 啟用 Google Drive API。
3. Google Auth Platform → Data Access → Add or Remove Scopes，加入：
   https://www.googleapis.com/auth/drive.file
4. 若 OAuth Audience 設為 External 且仍在 Testing，將實際登入的 Google 帳號加入 Test users。
5. 開啟拾分網站，先按「使用 Google 登入」，再按「連結 Google Drive」，完成 Google 授權。

網站會在使用者的 Google Drive 自動建立「拾分AI錯題本」資料夾。新照片及 PDF 會直接上傳至該資料夾；Firestore 僅保存錯題內容及 Drive file ID。程式不會要求完整 Drive 權限，也不會取得或保存 Google 密碼、refresh token。

## 舊資料遷移

- 原本存在瀏覽器 localStorage 的照片，在舊裝置登入並連結 Drive 後會自動上傳。
- 已存在 Firestore 的 R2 照片會保留 questionFileKey。若舊 R2 Worker 仍可連線，網站會先讀取舊照片，再將副本上傳到 Google Drive，並把 Drive file ID 寫回 Firestore。
- 遷移後仍保留舊 R2 key，不會自動刪除 R2 原檔；請在不同裝置確認 Drive 照片可正常讀取後，再自行決定是否停用舊 R2。
- 不要清除原裝置瀏覽器資料或刪除舊 R2 bucket，直到遷移確認完成。
- Drive OAuth access token 僅保存在目前頁面的記憶體中。重新整理或 token 過期後，按「連結 Google Drive」重新授權即可；這是預期的安全行為。

## 權限範圍

本程式只要求 drive.file，用來建立及讀寫本應用程式建立或由使用者透過本應用程式開啟的檔案，不要求整個 Google Drive 的完整讀取權限。

## 八、Google Drive 長期授權（避免每次重新整理都重新登入）

新版網站改用 Google Identity Services Authorization Code Flow。Google 授權碼會送到 Worker，由 Worker 與 Google 交換權杖；Refresh Token 會以 AES-GCM 加密後保存在私有 R2 bucket 的 `private/oauth/drive/{Firebase UID}.json`，不會寫入網頁、Firestore 或 GitHub。網站重新整理後會向 Worker 換取新的短效 Access Token。

### Worker 必要設定

在 Cloudflare → Workers & Pages → `ai-tutor` → Settings → Variables and Secrets 確認：

- Secret：`GOOGLE_CLIENT_SECRET`（剛建立的新 OAuth Client Secret）
- Text：`FIREBASE_PROJECT_ID=shifen-notebook`
- Secret：原有 `APP_TOKEN`
- R2 bucket binding：`SHIFEN_FILES` 指向私有 bucket `shifen-notebook-files`

### 部署新版 Worker

GitHub 更新不會自動更新手動部署的 Worker。合併新版程式後，請到 Cloudflare → Workers & Pages → `ai-tutor` → Edit code，將 GitHub 的 `worker/index.js` 完整內容貼入並 Deploy。

### 第一次重新連結

1. 開啟拾分網站並使用主要 Google 帳號登入。
2. 按「授權／重新授權 Google Drive」，完成 Google 授權。
3. 若 Google 回覆沒有提供長期授權憑證，請到 <https://myaccount.google.com/connections> 撤銷「拾分」的存取權，再回到網站重新授權。
4. 成功後重新整理頁面，網站應能自動向 Worker 更新 Access Token，不必每次重新授權。

注意：若 Google OAuth Audience 為 External 且發布狀態仍是 Testing，Refresh Token 可能在 7 天後失效；正式長期使用請將 OAuth 應用程式發布至 In production，並完成 Google 要求的驗證（如適用）。
