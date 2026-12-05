# 拾分 AI 解題後端設定

網站部署在 GitHub Pages；AI 金鑰不能放在公開的前端。本資料夾提供 Cloudflare Worker 後端，透過 Google Gemini API（gemini-3.8-flash） 進行圖片理解、解題、手寫批改、類似題生成及追問。

## 需要準備
1. 一個 Cloudflare 帳號（Workers & Pages）。
2. 一組 Gemini API Key：到 Google AI Studio API keys 建立（https://aistudio.google.com/app/apikey）。
3. 自己建立一組長而隨機的 APP_TOKEN。這是網站呼叫 Worker 的第二道存取碼，不是 Gemini 金鑰。

Gemini API 的免費額度、可用模型及計費依 Google 當下政策與地區而定；超過免費額度可能產生費用，請先檢查用量與限制。

## 部署 Worker（使用 Cloudflare 網頁介面）
1. 登入 Cloudflare，進入 Workers & Pages → Create → Create Worker，名稱可用 shifen-ai-tutor。
2. 建立後選 Edit code，將本資料夾的 worker/index.js 全文貼上並部署。
3. 進入 Worker → Settings → Variables and Secrets，新增兩個類型為 Secret 的項目：
   - GEMINI_API_KEY：貼上 Google AI Studio 建立的 Gemini API Key。
   - APP_TOKEN：貼上自己產生的隨機存取碼（至少 32 個隨機字元）。
4. 儲存並重新部署。Worker 網址通常是 https://shifen-ai-tutor.<你的Cloudflare子網域>.workers.dev。
5. 開啟拾分網站 → 備份與設定，填入 Worker 網址及同一組 APP_TOKEN，按「儲存 AI 設定」再按「測試 AI 連線」。

## 建立 APP_TOKEN（Windows PowerShell）
在 PowerShell 執行下列指令，產生 128 位十六進位字串：
-join ((1..4 | ForEach-Object { [guid]::NewGuid().ToString("N") }))

把產生的字串同時放進 Cloudflare 的 APP_TOKEN Secret 和拾分網站的 AI 存取碼欄位。不要把 Gemini API Key 或 APP_TOKEN 貼到 GitHub、公開截圖或聊天訊息。

## API 路徑
- GET /api/health：檢查後端設定。
- POST /api/ai：AI 解題。支援 solve、check、similar、chat 四種任務。

## 安全提醒
- Gemini API Key 僅儲存在 Cloudflare Worker Secret；不要加入 Git。
- APP_TOKEN 會存在使用者自己的瀏覽器 localStorage，僅用來限制一般訪問，不等同登入系統。
- 這是單人自用原型。若要公開給多人，應加上正式登入、用量限制與 Cloudflare Rate Limiting，並設定 Gemini API 預算/配額。
- AI 可能誤讀圖片或計算錯誤；學生應核對題目條件及推導過程。
