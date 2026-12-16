function nonNegativeInteger(value){
 if(value===null||value===undefined||value==="")return null;
 const number=Number(value);
 return Number.isSafeInteger(number)&&number>=0?number:null;
}
export function normalizeProviderUsage(provider,payload){
 const key=String(provider||"").toLowerCase();
 let usage={};
 if(key==="gemini")usage=payload?.usageMetadata||{};
 else if(key==="groq")usage=payload?.usage||{};
 else if(key==="workers_ai")usage=payload?.usage||payload?.result?.usage||payload?.usageMetadata||{};
 else if(key==="zai")usage=payload?.usage||{};
 const input=nonNegativeInteger(usage.prompt_tokens??usage.input_tokens??usage.promptTokenCount);
 const output=nonNegativeInteger(usage.completion_tokens??usage.output_tokens??usage.candidatesTokenCount);
 const total=nonNegativeInteger(usage.total_tokens??usage.totalTokenCount);
 return {input_tokens:input,output_tokens:output,total_tokens:total,usage_reported:input!==null||output!==null||total!==null};
}
export function classifyProviderError(error){
 const message=String(error?.message||error||"");
 const status=Number((message.match(/(?:HTTP[_ ]|HTTP\s*)(\d{3})/i)||[])[1]||0);
 if(status===429||/rate.?limit|quota exceeded/i.test(message))return "rate_limited_or_quota";
 if(status===401||status===403||/unauthori[sz]ed|forbidden/i.test(message))return "authentication_or_permission";
 if(status>=500||/server error|temporarily unavailable/i.test(message))return "provider_server_error";
 if(/timeout|timed out|abort/i.test(message))return "timeout";
 if(/fetch failed|network|connection/i.test(message))return "network_error";
 return "request_failed";
}
