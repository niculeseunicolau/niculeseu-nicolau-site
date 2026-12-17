function nonNegativeInteger(value){
 if(value===null||value===undefined||value==="")return null;
 const number=Number(value);
 return Number.isSafeInteger(number)&&number>=0?number:null;
}
export function normalizeProviderUsage(provider,payload){
 const key=String(provider||"").toLowerCase();
 let usage={};
 if(key==="gemini")usage=payload?.usageMetadata||payload?.usage||{};
 else if(key==="groq")usage=payload?.usage||{};
 else if(key==="workers_ai")usage=payload?.usage||payload?.result?.usage||payload?.usageMetadata||{};
 else if(key==="zai"||key==="openrouter")usage=payload?.usage||{};
 const input=nonNegativeInteger(usage.prompt_tokens??usage.input_tokens??usage.promptTokenCount??usage.total_input_tokens);
 const output=nonNegativeInteger(usage.completion_tokens??usage.output_tokens??usage.candidatesTokenCount??usage.total_output_tokens);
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

export function extractGeminiText(payload){
 const candidates=Array.isArray(payload?.candidates)?payload.candidates:[];
 const candidateParts=candidates.flatMap(candidate=>Array.isArray(candidate?.content?.parts)?candidate.content.parts:[]);
 const candidateText=candidateParts.filter(part=>part&&part.thought!==true&&typeof part.text==="string").map(part=>part.text).filter(Boolean).join("\n").trim();
 if(candidateText)return candidateText;
 const outputSteps=Array.isArray(payload?.steps)?payload.steps.filter(step=>step?.type==="model_output"):[];
 const interactionText=outputSteps.flatMap(step=>Array.isArray(step?.content)?step.content:[]).filter(part=>part&&part.type==="text"&&typeof part.text==="string").map(part=>part.text).filter(Boolean).join("\n").trim();
 if(interactionText)return interactionText;
 const blockReason=String(payload?.promptFeedback?.blockReason||candidates.find(item=>item?.finishReason&&item.finishReason!=="STOP")?.finishReason||"").trim();
 if(blockReason)throw new Error("GEMINI_RESPONSE_BLOCKED:"+blockReason);
 const providerError=String(payload?.error?.message||"").trim();
 if(providerError)throw new Error("GEMINI_RESPONSE_ERROR: "+providerError.slice(0,240));
 throw new Error("GEMINI_RESPONSE_EMPTY_OR_UNSUPPORTED");
}
export function extractOpenAICompatibleText(payload,provider="provider"){
 const prefix=String(provider||"provider").toUpperCase();
 const content=payload?.choices?.[0]?.message?.content;
 const text=typeof content==="string"?content.trim():Array.isArray(content)?content.filter(part=>part&&typeof part.text==="string"&&(!part.type||part.type==="text")).map(part=>part.text).join("\n").trim():"";
 if(text)return text;
 const detail=String(payload?.error?.message||payload?.message||"").trim();
 if(detail)throw new Error(prefix+"_RESPONSE_ERROR: "+detail.slice(0,240));
 throw new Error(prefix+"_RESPONSE_EMPTY_OR_UNSUPPORTED");
}
export function extractWorkersAiText(payload){
 if(typeof payload==="string"&&payload.trim())return payload.trim();
 if(payload?.error)throw new Error("WORKERS_AI_RESPONSE_ERROR: "+String(payload.error.message||payload.error).slice(0,240));
 const raw=payload?.response??payload?.result?.response??payload?.output_text??payload?.text;
 if(typeof raw==="string"&&raw.trim())return raw.trim();
 if(raw&&typeof raw==="object")return JSON.stringify(raw);
 if(payload?.choices)return extractOpenAICompatibleText(payload,"workers_ai");
 throw new Error("WORKERS_AI_RESPONSE_EMPTY_OR_UNSUPPORTED");
}
