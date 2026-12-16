const RETRYABLE_STATUS=new Set([408,425,429,500,502,503,504]);
const RETRYABLE_WRITE_STATUS=new Set([429]);
const SAFE_METHODS=new Set(["GET","HEAD","OPTIONS","PUT","DELETE"]);
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
function retryAfterMs(header){
 if(!header)return 0;
 const seconds=Number(header);
 if(Number.isFinite(seconds))return clamp(seconds*1000,0,30000);
 const date=Date.parse(header);
 return Number.isFinite(date)?clamp(date-Date.now(),0,30000):0;
}
function transient(error){
 if(Number.isInteger(error?.status))return RETRYABLE_STATUS.has(error.status);
 return ["AbortError","TimeoutError","TypeError"].includes(error?.name);
}
function canRetry(method,error,options){
 if(options.allowUnsafeRetries===true)return transient(error);
 if(SAFE_METHODS.has(method))return transient(error);
 // A POST may have reached the model/provider even when the client times out.
 // Only an explicit HTTP 429 is retried: it is a provider rejection, not an
 // ambiguous transport failure that could duplicate a completed inference.
 return method==="POST"&&error?.status===429&&RETRYABLE_WRITE_STATUS.has(error.status);
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function fetchWithRetry(url,init={},options={}){
 const provider=String(options.provider||"provider"),timeoutMs=clamp(Number(options.timeoutMs)||60000,1000,120000),maxAttempts=clamp(Number(options.maxAttempts)||3,1,4),method=String(init.method||"GET").toUpperCase();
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
   if(!canRetry(method,error,options)||attempt===maxAttempts-1)throw error;
   lastError=error;
   const backoff=400*Math.pow(2,attempt)+Math.floor(Math.random()*250);
   await wait(Math.max(backoff,error.retryAfterMs));
  }catch(error){
   if(error?.status!==undefined)throw error;
   lastError=error;
   if(!canRetry(method,error,options)||attempt===maxAttempts-1){
    const wrapped=new Error(provider+" network/timeout failure: "+String(error?.message||error).slice(0,240));
    wrapped.code="PROVIDER_TRANSPORT_AMBIGUOUS";
    wrapped.cause=error;
    throw wrapped;
   }
   await wait(400*Math.pow(2,attempt)+Math.floor(Math.random()*250));
  }
 }
 throw lastError||new Error(provider+"_REQUEST_FAILED");
}
