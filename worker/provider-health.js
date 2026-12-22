import { summarizeOperationalError } from "./operational-errors.js";
export function normalizeProviderHealthChannel(value){
 const channel=String(value||"").trim().toLowerCase();
 if(["standard","advanced","vision"].includes(channel))return channel;
 // The durable ledger is intentionally constrained to the three supported
 // execution lanes. Media subtypes share the corresponding Gemini lane:
 // transcription uses the Standard model; TTS uses the Advanced model.
 if(channel==="transcription")return "standard";
 if(channel==="tts")return "advanced";
 return null;
}
export function providerShouldOpenCircuitImmediately(error){
 const status=Number.isInteger(error?.status)?error.status:null;
 return status===429||status===503;
}
export function providerCooldownSeconds(error,configuredSeconds=90){
 const base=Math.min(900,Math.max(15,Math.floor(Number(configuredSeconds)||90)));
 const status=Number.isInteger(error?.status)?error.status:null;
 const message=String(error?.message||error||"");
 if(status===429)return Math.max(base,300);
 if(status===503)return Math.max(base,120);
 if(/timeout|timed out|aborted/i.test(message))return Math.max(base,180);
 return base;
}
export async function providerCircuitIsOpen(env,provider,channel){
 // The breaker is a safety control: if its state cannot be read, do not send
 // another provider request while outage/rate-limit state is unknown.
 if(!env?.DB||typeof env.DB.prepare!=="function")return true;
 const healthChannel=normalizeProviderHealthChannel(channel);
 if(!healthChannel)return true;
 try{
  const row=await env.DB.prepare("SELECT circuit_open_until FROM provider_health WHERE provider=? AND channel=?").bind(provider,healthChannel).first();
  const until=row?.circuit_open_until?Date.parse(row.circuit_open_until):NaN;
  if(Number.isFinite(until)&&until>Date.now())return true;
  if(row?.circuit_open_until)await env.DB.prepare("UPDATE provider_health SET circuit_open_until=NULL,consecutive_failures=0,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE provider=? AND channel=? AND circuit_open_until=?").bind(provider,healthChannel,row.circuit_open_until).run().catch(()=>{});
  return false;
 }catch{return true}
}
export async function recordProviderHealth(env,provider,channel,success,latencyMs,error=null){
 try{
  if(!env?.DB||typeof env.DB.prepare!=="function")return false;
  const healthChannel=normalizeProviderHealthChannel(channel);
  if(!healthChannel)return false;
  const threshold=Math.min(10,Math.max(2,Math.floor(Number(env.AI_CIRCUIT_BREAKER_FAILURES)||4)));
  const cooldown=providerCooldownSeconds(error,env.AI_CIRCUIT_BREAKER_COOLDOWN_SECONDS);
  const latency=Math.max(0,Math.min(120000,Math.floor(Number(latencyMs)||0)));
  if(success){
   await env.DB.prepare("INSERT INTO provider_health(provider,channel,consecutive_failures,failures_total,successes_total,last_attempt_at,last_success_at,last_latency_ms,last_status_code,last_error,circuit_open_until) VALUES(?,?,0,0,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),?,NULL,NULL,NULL) ON CONFLICT(provider,channel) DO UPDATE SET consecutive_failures=0,successes_total=successes_total+1,last_attempt_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),last_success_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),last_latency_ms=excluded.last_latency_ms,last_status_code=NULL,last_error=NULL,circuit_open_until=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(provider,healthChannel,latency).run();
  }else{
   const status=Number.isInteger(error?.status)?error.status:null,detail=summarizeOperationalError(error);
   const openImmediately=providerShouldOpenCircuitImmediately(error)?1:0;
   await env.DB.prepare("INSERT INTO provider_health(provider,channel,consecutive_failures,failures_total,successes_total,last_attempt_at,last_latency_ms,last_status_code,last_error,circuit_open_until) VALUES(?,?,1,1,0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),?,?,?,CASE WHEN 1>=? OR ?=1 THEN datetime('now','+'||?||' seconds') ELSE NULL END) ON CONFLICT(provider,channel) DO UPDATE SET consecutive_failures=consecutive_failures+1,failures_total=failures_total+1,last_attempt_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),last_latency_ms=excluded.last_latency_ms,last_status_code=excluded.last_status_code,last_error=excluded.last_error,circuit_open_until=CASE WHEN consecutive_failures+1>=? OR ?=1 THEN datetime('now','+'||?||' seconds') ELSE circuit_open_until END,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(provider,healthChannel,latency,status,detail,threshold,openImmediately,cooldown,threshold,openImmediately,cooldown).run();
  }
  return true;
 }catch{return false}
}
