# 拾分｜AI 智慧錯題本

為國中生設計的個人化學習網站，支援手機、平板與電腦。網站可直接以訪客模式使用，不需要先註冊或登入。

## 核心功能
- 數學、國語、英文、地理、歷史、生物六大科目
- 題目照片上傳、裁切與瀏覽器端 OCR（繁體中文、英文）
- 錯題新增、搜尋、編輯、刪除與答案整理
- 間隔複習、隨機自我測驗、錯誤類型分析
- 英文單字卡、國語字詞卡、考試倒數、專注計時
- 訪客模式：資料保存在目前瀏覽器，不需要帳號；未登入 AI 每日 10 則額度由瀏覽器記錄
- 選擇性 Google 登入：每位使用者可同步自己的 Firestore 錯題與學習資料；照片可另外授權儲存至自己的 Google Drive
- AI 家教：圖片解題、逐步教學、手寫過程批改、錯誤診斷、類似題生成及追問
- AI 透過 Cloudflare Worker + Gemini API 串接；API 金鑰只存放在 Worker Secret，不公開在前端

## 用戶端優先架構
- 錯題管理、搜尋、複習排程、統計、字卡、課程、圖片壓縮、裁切及 OCR 優先在使用者瀏覽器執行。
- OCR、PDF、裁切、Firebase 登入及 Google Drive SDK 都採用按需載入；一般訪客開啟網站時不會載入這些大型套件。
- 未登入資料只寫入目前裝置的瀏覽器儲存空間，不會自動送到 Firebase。
- 登入後才使用 Firestore／Google Drive；雲端同步只寫入有變更的錯題，避免每次操作都重寫整本錯題本。
- 只有 AI 解題需要呼叫 Cloudflare Worker 與 Gemini；其他學習操作不需要 AI 後端。

## 訪客額度與資料提醒
- 未登入訪客每日可使用 10 則 AI 請求，台灣時間 00:00 重置。
- 額度保存在瀏覽器 localStorage，清除網站資料或更換瀏覽器／裝置可重新取得額度；這是簡易使用提醒，不是防止惡意濫用的伺服器端安全限制。
- 訪客資料只存在該裝置。清除瀏覽器資料前，請先使用網站提供的備份方式保存重要資料。
- 登入 Google 是選擇性功能，不是使用錯題本或 AI 解題的前提。登入使用者可將資料同步至自己的帳號。

## 部署
本專案使用 GitHub Pages。將 Source 設為 GitHub Actions 後，推送到 main 分支會自動部署。

網站網址：https://wuc361.github.io/AI-notebook/

## 後端設定
AI 金鑰只設定在 Cloudflare Worker Secret GEMINI_API_KEY。Firebase 僅供選擇性 Google 登入與雲端同步使用。詳細設定請參閱 FIREBASE-SETUP.md、GOOGLE-DRIVE-SETUP.md。
