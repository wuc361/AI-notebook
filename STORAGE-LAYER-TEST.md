# 拾分｜個人儲存層與整合測試

目前分支已將正式錯題本的個人資料儲存改接 IndexedDB 與 Google Drive；此 PR 尚未合併前，正式網站仍維持 main 版本。

## 正式網站的資料路徑
- 訪客：以 IndexedDB 的 `guest` owner 保存錯題、照片／PDF（本機資料 URL）、字卡、測驗資料與學習天數。
- Google 登入者：以 `user:<Firebase UID>` 隔離 IndexedDB 快取；授權 Drive 後，個人資料 JSON 與附件存入該 Google 帳號的「拾分 AI-notebook」資料夾。
- Drive 授權會檢查 OAuth 回傳的 Google 電子郵件是否與登入帳號相同，避免把資料同步到另一個 Google 帳號。
- Drive 主資料檔只有在所有待上傳附件成功後才更新；網路、授權或附件上傳失敗時，IndexedDB 本機資料保留。
- 公開課程目錄仍由 `publicCourses` 共用資料來源載入，不放入學生個人 Drive。
- 個人資料不再讀寫 Firestore `users/{uid}`；Firebase Auth 仍用於帳號登入及 AI API 身分驗證。
- OAuth Access Token 僅存在頁面記憶體，重新整理或權杖到期後需重新授權。

## 自動化測試
GitHub Actions 驗證包含：
1. Worker 與正式頁面 JavaScript 語法檢查。
2. IndexedDB JSON 與 Blob 寫入、讀取、刪除。
3. 不同 owner 的資料隔離。
4. Google Drive 資料夾、主資料檔寫入／讀取、附件上傳／下載／刪除。
5. 模擬 Drive 401 權杖過期。
6. 檢查正式 app 使用 IndexedDB／Drive 儲存個人資料，並保留公開課程共用來源。

## 手動 Google Drive 授權測試頁
部署後可開啟 `https://wuc361.github.io/AI-notebook/storage-test.html`。此頁會使用獨立的「拾分 Storage Test」資料夾與 `storage-test-data.json`，不會覆寫正式錯題本資料。授權測試仍須由使用者在瀏覽器中選擇自己的 Google 帳號完成；自動化 CI 不會取得或使用任何使用者的 OAuth 權杖。

## 發布前限制
- GitHub Actions 通過代表程式語法、模擬 IndexedDB 與模擬 Drive API 測試成功；不等於已在真實 Google 帳號完成 OAuth、Drive API 配額、跨裝置同步及瀏覽器實測。
- 首次 Drive 連結若雲端已有資料，會先把目前裝置的 IndexedDB 狀態另存為本機備份，再載入雲端版本；不會刪除該備份。
- 本專案目前不執行舊版 Firestore 個人資料遷移，依照專案初期階段的決定，舊資料可忽略。
- 不承諾無限量免費：Google Drive 配額、Drive API 限額、Firebase Auth 與 Gemini API 仍依各服務方案及配額運作。