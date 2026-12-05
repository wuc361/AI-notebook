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