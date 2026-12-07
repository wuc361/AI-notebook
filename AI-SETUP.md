# 拾分 AI 解題後端設定

拾分網站部署在 GitHub Pages。一般錯題管理、複習、統計、圖片裁切與 OCR 都在使用者瀏覽器執行；只有 AI 解題、批改、類似題及追問會呼叫 Cloudflare Worker，再由 Worker 呼叫 Gemini API。

## 使用者體驗
- 未登入訪客可以直接使用網站與 AI 解題，不需要建立帳號。
- 未登入訪客每日 10 則 AI 額度由瀏覽器 localStorage 記錄，台灣時間 00:00 重置。
- Google 登入是選擇性功能，只用於個人錯題及學習資料雲端同步。
- 瀏覽器額度可因清除網站資料或更換裝置而重置，不能視為嚴格的伺服器端防濫用機制。

## Worker 必要設定
1. Cloudflare Workers & Pages 建立或開啟拾分使用的 Worker。
2. 在 Worker → Settings → Variables and Secrets，新增 Secret：
   - GEMINI_API_KEY：Google AI Studio 建立的 Gemini API Key。
3. 可新增文字變數 FIREBASE_PROJECT_ID=shifen-notebook，供 Worker 驗證已登入使用者的 Firebase ID Token。
4. 將 worker/index.js 部署至目前網站設定的 AI Worker 網址：https://ai-tutor.k-k-nunu.workers.dev。

Gemini API 的免費額度、可用模型及計費依 Google 當下政策與地區而定；超過免費額度可能產生費用，請在 Google AI Studio 檢查用量與限制。

## API 路徑
- GET /api/health：檢查 Worker 是否可連線。
- POST /api/ai：AI 解題。支援 solve、check、similar、chat 四種任務。
- 未登入請求不需 Firebase Token；登入請求會附上 Firebase ID Token。

## 安全與成本提醒
- Gemini API Key 僅儲存在 Cloudflare Worker Secret，絕不可放入公開的 index.html。
- 瀏覽器每日 10 則額度是方便一般訪客使用的簡易限制；若網站公開後遭大量惡意請求，仍需要 Cloudflare Rate Limiting 或伺服器端額度管理。
- Worker 目前另有每 IP 短時間請求保護，但未配置 Cloudflare Rate Limiting binding 時，記憶體計數僅屬盡力保護，無法作為嚴格配額。
- AI 可能誤讀圖片或計算錯誤；學生應核對題目條件及推導過程。
