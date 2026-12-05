# 拾分｜AI 智慧錯題本

為國中生設計的個人化學習網站，支援手機、平板與電腦。

## 核心功能
- 數學、國語、英文、地理、歷史、生物六大科目
- 題目照片上傳與瀏覽器 OCR（繁體中文、英文）
- 錯題新增、搜尋、編輯、刪除與答案整理
- 間隔複習、隨機自我測驗、錯誤類型分析
- 英文單字卡、國語字詞卡、考試倒數、專注計時
- Google 帳號登入、Firestore 雲端同步與 Google Drive 照片/PDF 保存（drive.file 最小範圍授權）
- 首次登入自動遷移舊裝置 localStorage 資料
- JSON 匯出／匯入備份
- AI 家教：圖片解題、逐步教學、手寫過程批改、錯誤診斷、類似題生成、追問對話
- AI 透過 Cloudflare Worker + Gemini API 串接；API 金鑰存放在 Worker Secret，不公開在前端

## 部署
本專案使用 GitHub Pages。若尚未啟用，請到 **Settings → Pages → Build and deployment**，將 Source 設為 **GitHub Actions**。之後推送到 main 分支會自動部署。

網站網址： https://wuc361.github.io/AI-notebook/

## 資料與 AI 說明
尚未設定 Firebase 時，資料仍保存在瀏覽器 localStorage。完成 Google 登入與 Firebase 設定後，錯題及學習資料會同步至 Firestore；按下「連結 Google Drive」並授權後，題目照片/PDF 會自動保存至使用者 Drive 的「拾分AI錯題本」資料夾。既有本機照片會在授權後上傳；既有 R2 照片可在舊 Worker 仍可用時讀取並逐步複製至 Drive，確認遷移前不會刪除 R2 原檔。設定步驟請參閱 [FIREBASE-SETUP.md](FIREBASE-SETUP.md) 與 [GOOGLE-DRIVE-SETUP.md](GOOGLE-DRIVE-SETUP.md)。
OCR 使用 Tesseract.js CDN，須連線網路；數學符號辨識後請自行核對。
AI 前端介面及後端 Worker 程式已加入，但必須依照 [AI-SETUP.md](AI-SETUP.md) 部署 Cloudflare Worker、設定 Gemini API Key 與 APP_TOKEN，網站才會真正啟用 AI 解題。Gemini API 使用額度及費用依 Google 當下政策而定。
