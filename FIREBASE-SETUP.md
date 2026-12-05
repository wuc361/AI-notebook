# 拾分｜Firebase Google 登入與雲端同步設定

本專案使用 Firebase Authentication（Google 登入）、Cloud Firestore（題目與學習資料）及 Cloud Storage for Firebase（題目照片、PDF）。

## 1. 建立 Firebase 專案與 Web App

1. 前往 https://console.firebase.google.com/ 建立專案，例如 `shifen-notebook`。
2. 在專案總覽新增 Web App，名稱可設為「拾分 Web」。
3. 複製 Firebase SDK 設定物件中的 `apiKey`、`authDomain`、`projectId`、`storageBucket`、`messagingSenderId`、`appId`。
4. 編輯 GitHub 專案的 `index.html`，搜尋 `const FIREBASE_CONFIG=`，將六個 `YOUR_...` 佔位值替換成 Firebase Console 提供的實際值。不要把服務帳戶私密金鑰放進前端。

Firebase Web API key 是前端識別設定，不是服務帳戶私密金鑰；資料安全必須依靠下方的 Authentication 與 Security Rules。

## 2. 啟用 Google 登入

1. Firebase Console → Authentication → Get started。
2. Sign-in method → Google → Enable。
3. 選擇支援電子郵件，儲存。
4. Authentication → Settings → Authorized domains，加入 `wuc361.github.io`。

## 3. 建立 Cloud Firestore

1. Firebase Console → Firestore Database → Create database。
2. 建議選擇離使用者較近的區域，例如 `asia-east1`（若建立時可選）。
3. 建立後，開啟 Rules，將本專案 `firestore.rules` 的完整內容貼上並 Publish。

資料路徑會使用 `users/{Google UID}/records` 和 `users/{Google UID}/app/state`。規則只允許登入者讀寫自己的 UID 範圍。

## 4. 建立 Cloud Storage（照片與 PDF）

1. Firebase Console → Storage → Get started，建立預設 bucket。
2. 開啟 Storage → Rules，貼上本專案 `storage.rules` 並 Publish。
3. 確認 `index.html` 的 `storageBucket` 完全照抄 Firebase Web App 設定，不要自行猜測 bucket 網域。

**重要帳務提醒：**截至 2026 年，Cloud Storage for Firebase 必須使用 Blaze 即付即用方案並連結 Cloud Billing 帳戶；即使實際用量可能落在免費額度內，仍須先連結帳單帳戶。若目前沒有可連結的 Cloud Billing 帳戶，Google 登入與 Firestore 文字資料同步仍可先啟用，但照片/PDF 雲端上傳會失敗，必須等 Storage 可用後再完成照片遷移。請先設定預算通知並查看官方價格，不要在不了解費用前升級。

官方說明：
- https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024
- https://firebase.google.com/docs/storage/web/start

## 5. 部署網站並測試

1. 將設定提交到 GitHub，等待 GitHub Actions 部署完成。
2. 開啟 https://wuc361.github.io/AI-notebook/。
3. 按「使用 Google 登入」，選擇 Google 帳號。
4. 首次登入會自動將目前瀏覽器的舊錯題、學習資料與可用照片遷移到該帳號的雲端。
5. 看到「雲端同步完成」後，再用另一台裝置開啟相同網站並登入同一個 Google 帳號測試。

## 6. 舊資料遷移與注意事項

- 第一次登入且雲端尚無資料時，會將此裝置的 localStorage 資料遷移至雲端。
- 若雲端已有資料，會保留雲端資料，並把本機尚未存在的錯題補上；同 ID 以雲端版本為主。
- 題目照片會上傳至 Storage，Firestore 只保存檔案路徑與題目文字。
- 不同 Google 帳號不會共用彼此資料。
- 登出不會刪除雲端資料。
- 請在舊手機仍能開啟原錯題本時先完成第一次登入及同步；確認新手機可讀取後，再清除舊手機資料。
- 保留 JSON 匯出功能作為額外備份。若有大量舊照片，首次遷移可能需要較長時間。
- 若瀏覽器擋住 Google Popup，請允許彈出視窗後重試。

## 7. 故障排除

- `auth/unauthorized-domain`：在 Authentication → Settings → Authorized domains 加入 `wuc361.github.io`。
- `permission-denied`：確認 Firestore Rules 已 Publish。
- Storage `storage/unauthorized`：確認 Storage Rules 已 Publish，且登入帳號 UID 路徑一致。
- Storage 402/403 或 Billing 錯誤：確認專案已連結 Blaze Cloud Billing 帳戶。
- `Firebase: No Firebase App '[DEFAULT]'`：確認 Web App 設定已完整填入且部署更新。
