const MODEL = "gemini-2.5-flash";
const ALLOWED_ORIGINS = new Set(["https://wuc361.github.io"]);
function cors(origin) {
  const allowed = ALLOWED_ORIGINS.has(origin) || origin === "http://localhost:8000" || origin === "http://127.0.0.1:8000";
  return {"Access-Control-Allow-Origin":allowed?origin:"https://wuc361.github.io","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Max-Age":"86400","Vary":"Origin"};
}
function json(data,status,headers){return new Response(JSON.stringify(data),{status,headers:{...headers,"Content-Type":"application/json; charset=utf-8"}})}
function promptFor(p){
 const base="你是「拾分」國中生專屬 AI 家教。請使用臺灣繁體中文、臺灣國中課程用語，語氣耐心清楚，不要只給答案。學生年級："+(p.grade||"國中")+"；科目："+(p.subject||"未指定")+"；單元："+(p.unit||"未指定")+"。\n題目文字（圖片可能補充或修正文字）："+(p.question||"請仔細讀取附上的題目圖片")+"\n學生作答／解題過程："+(p.myWork||"尚未提供")+"\n學生目前記錄的答案："+(p.answer||"尚未提供")+"\n請仔細讀取所有圖片；若圖片模糊、條件不完整或無法辨識，先明確指出，不可自行捏造題目。數學請逐步列式並檢查計算；英文請解釋文法與單字；國語請說明字詞、修辭或閱讀線索；地理、歷史、生物請說明關鍵概念與判斷依據。";
 if(p.action==="check")return base+"\n任務：批改學生的解題過程。依序輸出：①判斷（正確／部分正確／需要修正）；②逐步檢查學生每一步；③第一個錯誤發生的位置與原因；④正確解法；⑤下次避免同類錯誤的方法。若有手寫解題照片，請辨識後再批改。不要因學生答案與標準格式不同就判錯。";
 if(p.action==="similar")return base+"\n任務：依原題產生 1 道難度相近、考查相同觀念但數字或情境不同的全新練習題。輸出：練習題、作答提示（不要直接洩漏答案）、正確答案、逐步解析、這題在練什麼。確認新題答案正確且條件完整。";
 if(p.action==="chat")return base+"\n學生的追問："+(p.followup||"請再解釋一次")+"。請直接回答追問，承接目前題目脈絡；若缺少前文，請以目前題目和學生作答為基礎。";
 return base+"\n任務：完整教會學生這題。依序輸出：①題目在問什麼（整理已知與求解）；②核心觀念／公式；③逐步解題（每一步說明為什麼）；④正確答案；⑤常見陷阱；⑥一個記憶或檢查技巧。若有學生作答，也請指出可能錯誤與改善方式。避免跳步，解釋要符合國中生程度。";
}
export default {
 async fetch(request,env){
  const origin=request.headers.get("Origin")||"",headers=cors(origin);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(origin&&!ALLOWED_ORIGINS.has(origin)&&origin!=="http://localhost:8000"&&origin!=="http://127.0.0.1:8000")return json({error:"不允許的網站來源"},403,headers);
  const url=new URL(request.url);
  if(url.pathname==="/api/health"&&request.method==="GET"){
   if(!env.APP_TOKEN||request.headers.get("Authorization")!=="Bearer "+env.APP_TOKEN)return json({error:"存取碼錯誤"},401,headers);
   return json({ok:true,model:MODEL},200,headers);
  }
  if(url.pathname!=="/api/ai"||request.method!=="POST")return json({error:"找不到此 API 路徑"},404,headers);
  if(!env.GEMINI_API_KEY||!env.APP_TOKEN)return json({error:"後端尚未設定 GEMINI_API_KEY 或 APP_TOKEN"},503,headers);
  if(request.headers.get("Authorization")!=="Bearer "+env.APP_TOKEN)return json({error:"存取碼錯誤，請檢查 AI 設定"},401,headers);
  const length=Number(request.headers.get("Content-Length")||0);
  if(length>15000000)return json({error:"圖片或資料過大，請縮小圖片後再試"},413,headers);
  try{
   const p=await request.json(),actions=new Set(["solve","check","similar","chat"]);
   if(!actions.has(p.action))return json({error:"不支援的 AI 任務"},400,headers);
   if(!p.question&&!(p.images&&p.images.length))return json({error:"請提供題目文字或圖片"},400,headers);
   const parts=[{text:promptFor(p)}];
   for(const img of (p.images||[]).slice(0,2)){
    if(!img||!["image/jpeg","image/png","image/webp"].includes(img.mimeType)||typeof img.data!=="string"||img.data.length>9000000)continue;
    parts.push({inline_data:{mime_type:img.mimeType,data:img.data}});
   }
   const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+MODEL+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},body:JSON.stringify({contents:[{role:"user",parts}],generationConfig:{temperature:0.35,maxOutputTokens:3500}})});
   const result=await response.json();
   if(!response.ok)return json({error:result?.error?.message||"Gemini API 呼叫失敗"},502,headers);
   const text=(result?.candidates?.[0]?.content?.parts||[]).map(x=>x.text||"").join("\n").trim();
   if(!text)return json({error:"AI 沒有產生文字，可能是題目不完整或內容遭安全政策阻擋"},502,headers);
   return json({text,model:MODEL},200,headers);
  }catch(e){return json({error:e?.message||"伺服器處理失敗"},500,headers)}
 }
};