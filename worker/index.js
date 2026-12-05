const MODEL = "gemini-3.8-flash";
const ALLOWED_ORIGINS = new Set(["https://wuc361.github.io"]);
function cors(origin) {
  const allowed = ALLOWED_ORIGINS.has(origin) || origin === "http://localhost:8000" || origin === "http://127.0.0.1:8000";
  return {"Access-Control-Allow-Origin":allowed?origin:"https://wuc361.github.io","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type, X-Firebase-ID-Token, X-Requested-With","Access-Control-Max-Age":"86400","Vary":"Origin"};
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

function b64encode(bytes){let s="";for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(s)}
function b64decode(value){return Uint8Array.from(atob(value),c=>c.charCodeAt(0))}
async function driveTokenKey(env){const material=new TextEncoder().encode(String(env.GOOGLE_CLIENT_SECRET||"")+"|shifen-notebook-drive-token-v1");const digest=await crypto.subtle.digest("SHA-256",material);return crypto.subtle.importKey("raw",digest,{name:"AES-GCM"},false,["encrypt","decrypt"])}
async function storeDriveRefreshToken(env,uid,refreshToken){const iv=crypto.getRandomValues(new Uint8Array(12)),key=await driveTokenKey(env),plain=new TextEncoder().encode(JSON.stringify({refreshToken,updatedAt:Date.now()})),cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,plain);await env.SHIFEN_FILES.put("private/oauth/drive/"+uid+".json",JSON.stringify({v:1,iv:b64encode(iv),data:b64encode(new Uint8Array(cipher))}),{httpMetadata:{contentType:"application/json"}})}
async function readDriveRefreshToken(env,uid){const object=await env.SHIFEN_FILES.get("private/oauth/drive/"+uid+".json");if(!object)return null;const record=await object.json();if(record.v!==1)throw Error("Google Drive 授權資料格式不支援");const key=await driveTokenKey(env),plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:b64decode(record.iv)},key,b64decode(record.data));return JSON.parse(new TextDecoder().decode(plain)).refreshToken||null}
async function handleDriveOAuth(request,env,url,headers,origin){
 if(!env.SHIFEN_FILES)return json({error:"R2 尚未綁定 SHIFEN_FILES，請先確認 Worker 的 R2 bucket binding。"},503,headers);
 if(!env.GOOGLE_CLIENT_SECRET)return json({error:"Worker 尚未設定 GOOGLE_CLIENT_SECRET。"},503,headers);
 if(!env.FIREBASE_PROJECT_ID)return json({error:"Worker 尚未設定 FIREBASE_PROJECT_ID。"},503,headers);
 if(request.headers.get("Authorization")!=="Bearer "+env.APP_TOKEN)return json({error:"存取碼錯誤"},401,headers);
 if(request.headers.get("X-Requested-With")!=="XmlHttpRequest")return json({error:"授權請求來源驗證失敗"},403,headers);
 const identity=await verifyFirebaseToken(request.headers.get("X-Firebase-ID-Token")||"",env.FIREBASE_PROJECT_ID);
 if(!identity||!identity.emailVerified||identity.email!=="k.k.nunu@gmail.com")return json({error:"請先使用主要 Google 帳號登入拾分。"},401,headers);
 const key="private/oauth/drive/"+identity.uid+".json";
 if(request.method==="POST"&&url.pathname==="/api/drive/oauth/callback"){
  try{
   const body=await request.json(),code=String(body.code||"");
   if(!code||code.length>4096)return json({error:"Google 授權碼無效，請重新授權。"},400,headers);
   const form=new URLSearchParams({code,client_id:env.GOOGLE_OAUTH_CLIENT_ID||"259494405980-07o89n6d77af2isnml808ivs33qlonb0.apps.googleusercontent.com",client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:origin,grant_type:"authorization_code"});
   const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:form.toString()});
   const tokens=await response.json();
   if(!response.ok||!tokens.access_token)return json({error:tokens.error_description||tokens.error||"Google 授權碼交換失敗。"},400,headers);
   let refreshToken=tokens.refresh_token||null;
   if(!refreshToken){try{refreshToken=await readDriveRefreshToken(env,identity.uid)}catch(e){}}
   if(!refreshToken)return json({error:"Google 沒有回傳長期授權憑證。請至 Google 帳戶的第三方連線設定，撤銷「拾分」存取權，再回到網站重新連結 Google Drive。"},409,headers);
   await storeDriveRefreshToken(env,identity.uid,refreshToken);
   return json({ok:true,access_token:tokens.access_token,expires_in:Number(tokens.expires_in)||3600},200,headers);
  }catch(e){return json({error:e?.message||"Google 授權處理失敗"},500,headers)}
 }
 if(request.method==="GET"&&url.pathname==="/api/drive/token"){
  try{
   const refreshToken=await readDriveRefreshToken(env,identity.uid);
   if(!refreshToken)return json({error:"尚未完成 Google Drive 長期授權，請按「授權／連結 Google Drive」。"},404,headers);
   const form=new URLSearchParams({client_id:env.GOOGLE_OAUTH_CLIENT_ID||"259494405980-07o89n6d77af2isnml808ivs33qlonb0.apps.googleusercontent.com",client_secret:env.GOOGLE_CLIENT_SECRET,refresh_token:refreshToken,grant_type:"refresh_token"});
   const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:form.toString()});
   const tokens=await response.json();
   if(!response.ok||!tokens.access_token){if(tokens.error==="invalid_grant")await env.SHIFEN_FILES.delete(key);return json({error:tokens.error_description||tokens.error||"Google Drive 權杖更新失敗，請重新授權。"},401,headers)}
   return json({access_token:tokens.access_token,expires_in:Number(tokens.expires_in)||3600},200,headers);
  }catch(e){return json({error:e?.message||"讀取 Google Drive 授權失敗"},500,headers)}
 }
 return json({error:"不支援的 Google Drive 授權操作"},405,headers);
}

async function handleFiles(request,env,url,headers){
 if(!env.SHIFEN_FILES)return json({error:"R2 尚未綁定：請在 Cloudflare Worker 加入 SHIFEN_FILES R2 bucket binding"},503,headers);
 if(!env.FIREBASE_PROJECT_ID)return json({error:"Worker 尚未設定 FIREBASE_PROJECT_ID"},503,headers);
 const identity=await verifyFirebaseToken(request.headers.get("X-Firebase-ID-Token")||"",env.FIREBASE_PROJECT_ID);
 if(!identity)return json({error:"Google 登入憑證無效或已過期，請重新登入"},401,headers);
 if(request.method==="POST"&&url.pathname==="/api/files/upload"){
  try{
   const body=await request.json(),recordId=String(body.recordId||""),dataUrl=String(body.dataUrl||""),comma=dataUrl.indexOf(","),mime=dataUrl.slice(5,comma),encoded=dataUrl.slice(comma+1);
   if(!/^[A-Za-z0-9_-]{1,100}$/.test(recordId))return json({error:"錯題編號格式不正確"},400,headers);
   if(!["image/jpeg","image/png","image/webp","application/pdf"].includes(mime)||!encoded||[...encoded].some(c=>!"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=".includes(c)))return json({error:"只支援 JPG、PNG、WebP 圖片與 PDF"},400,headers);
   const raw=atob(encoded);if(raw.length>8*1024*1024)return json({error:"單一檔案上限為 8 MB"},413,headers);
   const key=identity.uid+"/questions/"+recordId,bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
   await env.SHIFEN_FILES.put(key,bytes,{httpMetadata:{contentType:mime}});
   return json({ok:true,key,size:bytes.length,contentType:mime},200,headers);
  }catch(e){return json({error:e?.message||"上傳檔案失敗"},500,headers)}
 }
 const key=url.searchParams.get("key")||"";
 if(!key||!key.startsWith(identity.uid+"/questions/")||key.includes(".."))return json({error:"沒有權限存取此檔案"},403,headers);
 if(request.method==="GET"&&url.pathname==="/api/files"){
  const object=await env.SHIFEN_FILES.get(key);if(!object)return json({error:"找不到雲端題目檔案"},404,headers);
  const h=new Headers(headers);h.set("Content-Type",object.httpMetadata?.contentType||"application/octet-stream");h.set("Cache-Control","private, no-store");h.set("Content-Length",String(object.size));
  return new Response(object.body,{status:200,headers:h});
 }
 if(request.method==="DELETE"&&url.pathname==="/api/files"){await env.SHIFEN_FILES.delete(key);return json({ok:true},200,headers)}
 return json({error:"不支援的檔案操作"},405,headers);
}
export default {
 async fetch(request,env){
  const origin=request.headers.get("Origin")||"",headers=cors(origin);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(origin&&!ALLOWED_ORIGINS.has(origin)&&origin!=="http://localhost:8000"&&origin!=="http://127.0.0.1:8000")return json({error:"不允許的網站來源"},403,headers);
  const url=new URL(request.url);
  if(url.pathname==="/api/health"&&request.method==="GET"){
   return json({ok:true,model:MODEL},200,headers);
  }
  if(url.pathname.startsWith("/api/drive/")){\n   return handleDriveOAuth(request,env,url,headers,origin);\n  }\n  if(url.pathname.startsWith("/api/files")){
   if(request.headers.get("Authorization")!=="Bearer "+env.APP_TOKEN)return json({error:"存取碼錯誤"},401,headers);
   return handleFiles(request,env,url,headers);
  }
  if(url.pathname!=="/api/ai"||request.method!=="POST")return json({error:"找不到此 API 路徑"},404,headers);
  if(!env.GEMINI_API_KEY)return json({error:"後端尚未設定 GEMINI_API_KEY"},503,headers);
  if(!env.FIREBASE_PROJECT_ID)return json({error:"Worker 尚未設定 FIREBASE_PROJECT_ID"},503,headers);
  const identity=await verifyFirebaseToken(request.headers.get("X-Firebase-ID-Token")||"",env.FIREBASE_PROJECT_ID);
  if(!identity||!identity.emailVerified||identity.email!=="k.k.nunu@gmail.com")return json({error:"僅限主要 Google 帳號 k.k.nunu@gmail.com 使用 AI，請重新登入"},401,headers);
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
   const requestBody=JSON.stringify({contents:[{role:"user",parts}],generationConfig:{temperature:0.35,maxOutputTokens:3500}});
   const models=[MODEL,"gemini-3.5-flash-lite"];
   let result=null,usedModel=MODEL,lastError="",lastStatus=502;
   for(let mi=0;mi<models.length;mi++){
    usedModel=models[mi];
    for(let attempt=0;attempt<(mi===0?2:1);attempt++){
     let response;
     try{
      response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+usedModel+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},body:requestBody});
      result=await response.json();
     }catch(e){lastError=e?.message||"連線 Gemini API 失敗";lastStatus=502;continue}
     if(response.ok)break;
     lastStatus=response.status;lastError=result?.error?.message||"Gemini API 呼叫失敗";
     const temporary=[429,500,502,503,504].includes(response.status);
     if(!temporary) return json({error:lastError,status:response.status,model:usedModel},response.status>=400&&response.status<500?response.status:502,headers);
     if(mi===0&&attempt===0)await new Promise(resolve=>setTimeout(resolve,1200));
    }
    if(result&&result.candidates?.[0]?.content?.parts?.some(x=>x.text))break;
    result=null;
   }
   if(!result)return json({error:"Gemini 主要模型目前繁忙，已嘗試重試並切換備援模型仍未成功。最後錯誤："+lastError,status:lastStatus,modelsTried:models},503,headers);
   const text=(result?.candidates?.[0]?.content?.parts||[]).map(x=>x.text||"").join("\n").trim();
   if(!text)return json({error:"AI 沒有產生文字，可能是題目不完整或內容遭安全政策阻擋"},502,headers);
   return json({text,model:usedModel},200,headers);
  }catch(e){return json({error:e?.message||"伺服器處理失敗"},500,headers)}
 }
};