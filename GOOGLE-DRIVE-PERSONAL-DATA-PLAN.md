# 拾分｜Google Drive 個人資料中心改版計畫

> **目前實作狀態（2026-12-07）**：正式 app 已接入 IndexedDB 與 Google Drive 個人資料儲存；訪客使用本機 IndexedDB，登入者以 UID 隔離本機快取，授權 Drive 後同步個人主資料與附件。自動化語法、IndexedDB 隔離、Blob 與模擬 Drive API 測試已通過。真實 Google OAuth／使用者帳號與跨裝置操作仍需在部署後由使用者完成首次授權驗證。
>
## 目標

以每位登入學生自己的 Google Drive 作為個人學習資料的主要雲端儲存；未登入訪客使用瀏覽器 IndexedDB。平台不集中保存學生的個人錯題、照片、字卡或學習進度。

目前仍在初期階段，不規劃舊資料遷移，也不為舊版 Firestore 個人資料保留相容層。正式切換前仍會保留目前 main 分支作為回復點。

## 資料責任邊界

### 平台共用資料
- 公開自學課程目錄：保留在平台共用資料來源，所有訪客可讀。
- AI 解題服務設定及公開網站資源：由平台維護。
- 公開課程的新增、刪除權限應另行限制管理者；不可只用「任何登入者」作為管理權限。

### 個人資料
以下資料全部屬於學生本人：
- 錯題題目、OCR 文字、學生作答、AI 解析、筆記、章節、複習排程與熟練狀態。
- 錯題照片及 PDF。
- 單字／字卡、國字字卡、測驗及學習天數。
- 個人自學課程收藏、個人學習進度與設定。

登入使用者的雲端主資料與附件均存放於該使用者自己的 Google Drive；網站僅保留必要的本機快取。未登入使用者的個人資料只保存在本機 IndexedDB。

## Google Drive 儲存設計
- OAuth scope 優先採用 `https://www.googleapis.com/auth/drive.file`。
- 在使用者 Drive 建立「拾分 AI-notebook」資料夾。
- 使用版本化 JSON 主資料檔保存文字及學習資料；照片與 PDF 使用獨立檔案，主資料只保存 Drive file ID、MIME type、檔名及必要中繼資料。
- 本機 IndexedDB 作為快取與離線工作區；不得把大型照片／PDF 長期塞入 localStorage。
- 不把 Google Access Token、Refresh Token 或 OAuth Client Secret 寫入 localStorage、Firestore、GitHub 或前端原始碼。
- Drive 授權與 Firebase Authentication 登入是兩個獨立步驟，介面必須清楚顯示狀態。

## 同步安全要求
1. 未取得 Drive 授權時，不得假裝雲端同步成功；資料仍先保存在 IndexedDB。
2. Drive 請求失敗、網路中斷、配額不足或授權過期時，不得刪除本機資料。
3. 同步採先上傳附件、再寫入主資料檔的順序；只有主資料檔成功更新後，才標記該批次同步完成。
4. 同步需有資料版本、裝置識別及衝突處理；不可讓較舊裝置的快取無條件覆蓋較新的雲端資料。
5. 登出或切換帳號時，清除目前帳號的記憶體資料並依 UID 隔離 IndexedDB 快取；不可顯示前一位使用者的資料。
6. 使用者可以從自己的 Drive 直接查看、下載及刪除個人資料。
7. 公開課程目錄與個人課程收藏必須分開，不得把平台共用課程清單誤存為個人資料。

## 實作階段

### Phase 1 — 儲存層
- 建立 IndexedDB 本機儲存介面。
- 建立 Drive 資料夾、主資料檔及附件的讀寫介面。
- 建立資料版本、同步狀態及衝突處理。
- 保持 AI 解題及公開課程功能不變。

### Phase 2 — 個人資料整合
- 將錯題本、照片／PDF、字卡、測驗、複習歷史及學習天數改接統一儲存介面。
- 將個人課程收藏與公開課程目錄拆開。
- 移除個人資料對 Firestore 的讀寫依賴；Firestore 僅保留必要的公開共用資料（如仍採用）。

### Phase 3 — 登入與訪客流程
- 訪客：IndexedDB 本機模式。
- 登入：提示連結個人 Drive，授權完成後載入該帳號的 Drive 主資料。
- 登出：保留雲端資料，清除帳號專屬記憶體快取。
- 首次使用：在 Drive 尚無資料時建立空白資料檔，不執行舊資料遷移。

### Phase 4 — 驗證
- 訪客新增、編輯、刪除資料，重新整理後仍存在。
- 登入後新增錯題及附件，確認 Drive 可直接看到檔案。
- 換裝置登入同一帳號可讀取資料。
- 切換不同 Google 帳號不可互相讀取資料。
- 模擬離線、權杖過期、API 429/5xx、上傳中斷及同步衝突，確認資料不遺失。
- 確認公開課程仍可免登入瀏覽，且個人資料不寫入 Firestore。

## 目前程式碼檢查發現
- 現有 `index.html` 的個人錯題與學習狀態仍由 Firestore `users/{uid}` 儲存；Drive 目前主要存照片／PDF。
- 現有 Drive GIS token flow 使用短效 Access Token，僅存在頁面記憶體，重新整理後需要重新授權。
- `GOOGLE-DRIVE-SETUP.md` 描述的 Worker Authorization Code Flow／Refresh Token 端點，在目前 `worker/index.js` 中尚未找到實作；不可依照文件文字假設長期授權已完成。
- 現有 Worker 主要提供 AI API。改版時不得破壞 AI API、訪客 AI 額度限制及既有 CORS 行為。
- 現有 `db.courses` 代表公開課程清單，不應直接當作個人收藏資料。
- 現有 Firestore `publicCourses` 是公開課程目錄；其管理規則目前允許所有登入者新增、修改及刪除，正式開放前應另行限制管理者權限。

## 費用原則
- 不新增由平台付費提供的學生個人雲端儲存空間。
- 每位學生使用自己的 Google Drive 配額；一般個人 Google 帳號的 15 GB 與 Gmail、Google Photos 等服務共用，並非拾分專用。
- Google Drive API、OAuth 驗證、Cloudflare Worker、Firebase Authentication 及 Gemini API 均有各自配額或免費層限制；不得對外承諾無限量免費。