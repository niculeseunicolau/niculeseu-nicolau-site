const enc=new TextEncoder();
const hex=value=>Array.from(new Uint8Array(value),x=>x.toString(16).padStart(2,"0")).join("");
const encode=value=>encodeURIComponent(String(value)).replace(/[!'()*]/g,x=>"%"+x.charCodeAt(0).toString(16).toUpperCase());
async function hmac(key,value){const k=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return new Uint8Array(await crypto.subtle.sign("HMAC",k,enc.encode(value)))}
async function keyFor(secret,date){const a=await hmac(enc.encode("AWS4"+secret),date),b=await hmac(a,"auto"),c=await hmac(b,"s3");return hmac(c,"aws4_request")}
export async function r2ReadUrl(env,objectKey,expires=600){
 if(!env.CF_ACCOUNT_ID||!env.R2_BUCKET_NAME||!env.R2_ACCESS_KEY_ID||!env.R2_SECRET_ACCESS_KEY)throw new Error("R2_PRESIGNED_READ_CREDENTIALS_MISSING");
 if(!Number.isInteger(expires)||expires<60||expires>3600)throw new Error("R2_PRESIGNED_EXPIRY_INVALID");
 const now=new Date(),amz=now.toISOString().replace(/[:-]|\.\d{3}/g,""),date=amz.slice(0,8);
 const host=String(env.R2_BUCKET_NAME)+"."+String(env.CF_ACCOUNT_ID)+".r2.cloudflarestorage.com";
 const path="/"+String(objectKey).split("/").map(encode).join("/");
 const scope=date+"/auto/s3/aws4_request",params=new URLSearchParams();
 params.set("X-Amz-Algorithm","AWS4-HMAC-SHA256");params.set("X-Amz-Credential",env.R2_ACCESS_KEY_ID+"/"+scope);params.set("X-Amz-Date",amz);params.set("X-Amz-Expires",String(expires));params.set("X-Amz-SignedHeaders","host");
 const query=[...params.entries()].map(([k,v])=>[encode(k),encode(v)]).sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1])).map(x=>x.join("=")).join("&");
 const canonical=["GET",path,query,"host:"+host+"\n","host","UNSIGNED-PAYLOAD"].join("\n");
 const hash=hex(await crypto.subtle.digest("SHA-256",enc.encode(canonical))),stringToSign=["AWS4-HMAC-SHA256",amz,scope,hash].join("\n");
 const signature=hex(await hmac(await keyFor(env.R2_SECRET_ACCESS_KEY,date),stringToSign));
 return "https://"+host+path+"?"+query+"&X-Amz-Signature="+signature;
}
