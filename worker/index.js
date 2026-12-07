const MODEL = "gemini-3.8-flash";
// Best-effort fallback limiter for deployments without a Cloudflare rate-limit binding.
const localRateBuckets = new Map();
function allowGuestRequest(ip) {
 const now=Date.now(), key=ip||"unknown";
 let bucket=localRateBuckets.get(key);
 if(!bucket||now-bucket.start>=60000) bucket={start:now,count:0};
 bucket.count++;
 localRateBuckets.set(key,bucket);
 if(localRateBuckets.size>5000){for(const [k,v] of localRateBuckets)if(now-v.start>=60000)localRateBuckets.delete(k);}
 return bucket.count<=10;
}
const ALLOWED_ORIGINS = new Set(["https://wuc361.github.io"]);
function cors(origin) {
  const allowed = ALLOWED_ORIGINS.has(origin) || origin === "http://localhost:8000" || origin === "http://127.0.0.1:8000";
  return {"Access-Control-Allow-Origin":allowed?origin:"https://wuc361.github.io","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type, X-Firebase-ID-Token, X-Requested-With, X-Guest-ID","Access-Control-Max-Age":"86400","Vary":"Origin"};
}
function json(data,status,headers){return new Response(JSON.stringify(data),{status,headers:{...headers,"Content-Type":"application/json; charset=utf-8"}})}
function promptFor(p){
 const formatRules="\n【重要：學生閱讀格式】請只輸出一般繁體中文純文字，不要使用 Markdown、LaTeX 或程式碼格式。禁止輸出星號粗體標記（**）、井字標題（#）、反引號、美元符號數學標記（$ 或 $$）、\\frac、\\times、\\text、\\(、\\) 等公式原始碼。數學符號請改成國中生熟悉且能直接閱讀的文字或一般符號：乘法用 ×、除法用 ÷、分數用「分子 ÷ 分母」或「分之」描述；次方寫成「2 的 6 次方」，不要寫成上標公式碼；根號請寫「根號 9」。每一步用「第一步：」「第二步：」等純文字標題，運算過程分行呈現。單位請用正常中文括號，例如「（個）」「（倍）」。若需要分數線、指數或複雜公式，請用文字逐步解釋，絕不可輸出原始公式語法。回答完成後，請自行檢查一次，確保沒有上述標記或看起來像程式碼的內容。";
 const base="你是「拾分」國中生專屬 AI 家教。請使用臺灣繁體中文、臺灣國中課程用語，語氣耐心清楚，不要只給答案。學生年級："+(p.grade||"國中")+"；科目："+(p.subject||"未指定")+"；單元："+(p.unit||"未指定")+"。\\n題目文字（若有 OCR 或手動輸入）："+(p.question||"未提供文字題幹")+"\\n題目照片：若有附上第一張圖片，請直接仔細辨識照片中的完整題目，包括文字、數字、數學符號、表格、圖形、座標、選項及必要標示；以照片內容補足 OCR 遺漏，不可忽略題目圖片。若圖片模糊或有無法辨認之處，明確指出並詢問，不可猜測。若 OCR 文字與照片不同，以清晰可辨識的原始題目照片為準。\\n學生作答／解題過程："+(p.myWork||"尚未提供")+"\\n學生目前記錄的答案："+(p.answer||"尚未提供")+"\\n若有第二張圖片，視為學生手寫解題照片，只用來辨識學生作答步驟，不要與題目照片混淆。數學請逐步列式並檢查計算；英文請解釋文法與單字；國語請說明字詞、修辭或閱讀線索；地理、歷史、生物請說明關鍵概念與判斷依據。";;
 if(p.action==="check")return base+formatRules+"\n任務：批改學生的解題過程。依序輸出：①判斷（正確／部分正確／需要修正）；②逐步檢查學生每一步；③第一個錯誤發生的位置與原因；④正確解法；⑤下次避免同類錯誤的方法。若有手寫解題照片，請辨識後再批改。不要因學生答案與標準格式不同就判錯。";
 if(p.action==="similar")return base+formatRules+"\n任務：依原題產生 1 道難度相近、考查相同觀念但數字或情境不同的全新練習題。輸出：練習題、作答提示（不要直接洩漏答案）、正確答案、逐步解析、這題在練什麼。確認新題答案正確且條件完整。";
 if(p.action==="chat")return base+formatRules+"\n學生的追問："+(p.followup||"請再解釋一次")+"。請直接回答追問，承接目前題目脈絡；若缺少前文，請以目前題目和學生作答為基礎。";
 return base+formatRules+"\n任務：完整教會學生這題。請用精簡但完整的教學方式，依序輸出：①先說明題目要找什麼；②列出必要觀念或計算方法；③用 2 至 4 個清楚步驟完成解題，每一步只解釋一個重點；④明確標示最後答案與單位。只保留理解這題必須的內容，不要重複題意、不要額外加入冗長的常見陷阱或記憶技巧。若學生有作答，再用一小段指出最需要修正的地方。";
}

let firebaseJwksCache=null,firebaseJwksExpiry=0;
function b64url(s){return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0))}
async function verifyFirebaseToken(token,projectId){
 try{
  const parts=token.split(".");if(parts.length!==3)return null;
  const header=JSON.parse(new TextDecoder().decode(b64url(parts[0]))),claims=JSON.parse(new TextDecoder().decode(b64url(parts[1])));
  const now=Math.floor(Date.now()/1000);
  if(header.alg!=="RS256"||!claims.sub||claims.sub.length>128||claims.aud!==projectId||claims.iss!=="https://securetoken.google.com/"+projectId||claims.exp<=now||claims.iat>now+60)return null;
  if(!firebaseJwksCache||Date.now()>firebaseJwksExpiry){const response=await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");if(!response.ok)return null;firebaseJwksCache=await response.json();firebaseJwksExpiry=Date.now()+3600000;}
  const jwk=firebaseJwksCache.keys.find(k=>k.kid===header.kid);if(!jwk)return null;
  const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
  const signed=new TextEncoder().encode(parts[0]+"."+parts[1]);
  return await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,b64url(parts[2]),signed)?{uid:claims.sub,email:String(claims.email||"").toLowerCase(),emailVerified:claims.email_verified===true}:null;
 }catch(e){return null}
}

export default {
 async fetch(request,env){
  const requestStartedAt=Date.now();
  const origin=request.headers.get("Origin")||"",headers=cors(origin);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(origin&&!ALLOWED_ORIGINS.has(origin)&&origin!=="http://localhost:8000"&&origin!=="http://127.0.0.1:8000")return json({error:"不允許的網站來源"},403,headers);
  const url=new URL(request.url);
  if(url.pathname==="/api/health"&&request.method==="GET"){
   return json({ok:true,model:MODEL},200,headers);
  }
  if(url.pathname!=="/api/ai"||request.method!=="POST")return json({error:"找不到此 API 路徑"},404,headers);
  if(!env.GEMINI_API_KEY)return json({error:"後端尚未設定 GEMINI_API_KEY"},503,headers);
  const ip=request.headers.get("CF-Connecting-IP")||"unknown";
  const length=Number(request.headers.get("Content-Length")||0);
  if(length>15000000)return json({error:"圖片或資料過大，請縮小圖片後再試"},413,headers);
  try{
   const rawBody=await request.text();
   if(new TextEncoder().encode(rawBody).length>15000000)return json({error:"圖片或資料過大，請縮小圖片後再試"},413,headers);
   const p=JSON.parse(rawBody),actions=new Set(["solve","check","similar","chat"]);
   if(!actions.has(p.action))return json({error:"不支援的 AI 任務"},400,headers);
   if(!p.question&&!(p.images&&p.images.length))return json({error:"請提供題目文字或圖片"},400,headers);
   if(typeof p.question!=="string"||p.question.length>12000||String(p.followup||"").length>4000||String(p.myWork||"").length>8000||String(p.answer||"").length>8000)return json({error:"輸入內容過長，請縮短題目或作答內容"},413,headers);
   if(p.images!==undefined&&!Array.isArray(p.images))return json({error:"圖片資料格式不正確"},400,headers);
   if((p.images||[]).length>2)return json({error:"一次最多上傳兩張圖片"},400,headers);
   const parts=[{text:promptFor(p)}];
   for(const img of (p.images||[])){
    if(!img||!["image/jpeg","image/png","image/webp"].includes(img.mimeType)||typeof img.data!=="string"||img.data.length>9000000)continue;
    parts.push({inline_data:{mime_type:img.mimeType,data:img.data}});
   }
   const authHeader=request.headers.get("Authorization")||"",firebaseToken=authHeader.startsWith("Bearer ")?authHeader.slice(7):request.headers.get("X-Firebase-ID-Token")||"";
   const verifiedUser=firebaseToken?await verifyFirebaseToken(firebaseToken,env.FIREBASE_PROJECT_ID||"shifen-notebook"):null;
   const isGuest=!verifiedUser;
   // Lightweight burst protection applies only to guests; signed-in users have no usage cap.
   if(isGuest){
    if(env.AI_RATE_LIMITER?.limit){
     const limit=await env.AI_RATE_LIMITER.limit({key:ip});
     if(!limit.success)return json({error:"目前使用 AI 的人較多，請稍候一分鐘再試。"},429,headers);
    }else if(!allowGuestRequest(ip)){
     return json({error:"單一網路每分鐘最多可提出 10 次 AI 請求，請稍候再試。"},429,headers);
    }
   }
   const requestBody=JSON.stringify({contents:[{role:"user",parts}],generationConfig:{temperature:0.35,maxOutputTokens:3500}});
   const timings={workerMs:0,authMs:0,geminiMs:0};
   const geminiStartedAt=Date.now();
   // Each model gets at most two bounded attempts. Transient overload/network errors
   // are retried briefly before moving to the fallback; total work stays below the
   // browser's 120-second request timeout.
   const models=[
    {name:MODEL,timeoutMs:22000,maxAttempts:2},
    {name:"gemini-3.5-flash-lite",timeoutMs:22000,maxAttempts:2}
   ];
   let result=null,usedModel=MODEL,lastError="",lastStatus=502;
   const attempts=[];
   const transientStatuses=new Set([408,429,500,502,503,504]);
   for(let mi=0;mi<models.length&&!result;mi++){
    const model=models[mi];
    for(let ai=0;ai<model.maxAttempts&&!result;ai++){
     usedModel=model.name;
     const controller=new AbortController();
     const timeoutId=setTimeout(()=>controller.abort("Gemini request timed out"),model.timeoutMs);
     const attemptStartedAt=Date.now();
     let response=null,body=null,shouldRetry=false;
     try{
      response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+usedModel+":generateContent",{
       method:"POST",
       headers:{"Content-Type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},
       body:requestBody,
       signal:controller.signal
      });
      body=await response.json().catch(()=>({}));
      const hasText=!!body?.candidates?.[0]?.content?.parts?.some(x=>x.text);
      const message=body?.error?.message||(response.ok?"AI 沒有回傳可讀取的文字":"Gemini API 呼叫失敗");
      attempts.push({model:usedModel,status:response.status,durationMs:Date.now()-attemptStartedAt,error:hasText?"":String(message).slice(0,240)});
      if(response.ok&&hasText){
       result=body;
       clearTimeout(timeoutId);
       break;
      }
      lastStatus=response.status;
      lastError=message;
      shouldRetry=transientStatuses.has(response.status)||response.ok;
      if(!response.ok&&!transientStatuses.has(response.status)){
       clearTimeout(timeoutId);
       timings.geminiMs=Date.now()-geminiStartedAt;
       timings.workerMs=Date.now()-requestStartedAt;
       return json({error:lastError,status:response.status,model:usedModel,attempts,timings},response.status>=400&&response.status<500?response.status:502,headers);
      }
     }catch(e){
      const timedOut=e?.name==="AbortError"||controller.signal.aborted;
      lastStatus=timedOut?504:502;
      lastError=timedOut?"Gemini 回應逾時（"+Math.round(model.timeoutMs/1000)+" 秒）":(e?.message||"連線 Gemini API 失敗");
      attempts.push({model:usedModel,status:timedOut?504:"network_error",durationMs:Date.now()-attemptStartedAt,error:String(lastError).slice(0,240)});
      shouldRetry=true;
     }finally{
      clearTimeout(timeoutId);
     }
     if(!result&&shouldRetry&&ai+1<model.maxAttempts){
      // Small jitter-free delay keeps retries bounded and avoids hammering an overloaded API.
      await new Promise(resolve=>setTimeout(resolve,700));
     }
    }
   }
   timings.geminiMs=Date.now()-geminiStartedAt;
   timings.workerMs=Date.now()-requestStartedAt;
   if(!result)return json({error:"Gemini 主要模型目前無法完成請求；已進行一次備援嘗試。最後錯誤："+lastError,status:lastStatus,model:usedModel,attempts,timings},503,headers);
   const text=(result?.candidates?.[0]?.content?.parts||[]).map(x=>x.text||"").join("\n").trim();
   if(!text)return json({error:"AI 沒有產生文字，可能是題目不完整或內容遭安全政策阻擋",model:usedModel,attempts,timings},502,headers);
   timings.workerMs=Date.now()-requestStartedAt;
   return json({text,model:usedModel,attempts,timings},200,headers);
  }catch(e){return json({error:e?.message||"伺服器處理失敗"},500,headers)}
 }
};
