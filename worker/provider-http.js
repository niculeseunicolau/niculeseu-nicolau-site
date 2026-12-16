const RETRYABLE_STATUS=new Set([408,425,429,500,502,503,504]);
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
function retryAfterMs(header){
 if(!header)return 0;
 const seconds=Number(header);
 if(Number.isFinite(seconds))return clamp(seconds*1000,0,30000);
 const date=Date.parse(header);
 return Number.isFinite(date)?clamp(date-Date.now(),0,30000):0;
}
const IDEMPOTENT_HTTP_METHODS=new Set(["GET","HEAD","OPTIONS","PUT","DELETE"]);
function transient(error,method){
 if(Number.isInteger(error?.status)){
  if(IDEMPOTENT_HTTP_METHODS.has(method))return RETRYABLE_STATUS.has(error.status);
  return method==="POST"&&error.status===429;
 }
 return IDEMPOTENT_HTTP_METHODS.has(method)&&["AbortError","TimeoutError","TypeError"].includes(error?.name);
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function fetchWithRetry(url,init={},options={}){
 const provider=String(options.provider||"provider"),method=String(init.method||"GET").toUpperCase(),timeoutMs=clamp(Number(options.timeoutMs)||60000,1000,120000),maxAttempts=clamp(Number(options.maxAttempts)||3,1,4);
 let lastError;
 for(let attempt=0;attempt<maxAttempts;attempt++){
  try{
   const signal=typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function"?AbortSignal.timeout(timeoutMs):init.signal;
   const response=await fetch(url,{...init,...(signal?{signal}:{})});
   if(response.ok)return response;
   const raw=await response.clone().text().catch(()=>"");
   let payload={};try{payload=JSON.parse(raw||"{}")}catch{}
   const detail=String(payload.error?.message||payload.error?.detail||payload.message||payload.detail||raw||"request failed").slice(0,320);
   const error=new Error(provider+" HTTP "+response.status+": "+detail);
   error.status=response.status;
   error.retryAfterMs=retryAfterMs(response.headers.get("Retry-After"));
   if(!transient(error,method)||attempt===maxAttempts-1)throw error;
   lastError=error;
   const backoff=400*Math.pow(2,attempt)+Math.floor(Math.random()*250);
   await wait(Math.max(backoff,error.retryAfterMs));
  }catch(error){
   if(error?.status!==undefined)throw error;
   lastError=error;
   if(!transient(error,method)||attempt===maxAttempts-1)throw new Error(provider+" network/timeout failure: "+String(error?.message||error).slice(0,240));
   await wait(400*Math.pow(2,attempt)+Math.floor(Math.random()*250));
  }
 }
 throw lastError||new Error(provider+"_REQUEST_FAILED");
}
