const ALLOWED = new Set(["required_fields","contains","min_length","max_length","valid_urls","citations_required"]);
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

export function verifyTaskResult({criteria,outputText,deliverable,toolResults=[]}) {
 const checks=[];
 const body=String(deliverable ?? "").trim();
 if(!body) return {status:"failed",reason:"EMPTY_DELIVERABLE",checks:[{check:"non_empty_deliverable",passed:false}]};
 checks.push({check:"non_empty_deliverable",passed:true});
 if(!Array.isArray(toolResults) || toolResults.some(x=>!x || x.status!=="completed")) {
  return {status:"failed",reason:"TOOL_EXECUTION_NOT_COMPLETED",checks:[...checks,{check:"tool_executions",passed:false}]};
 }
 checks.push({check:"tool_executions",passed:true});
 if(!isObject(criteria) || Object.keys(criteria).length===0) {
  return {status:"needs_human_review",reason:"CRITERIA_NOT_MACHINE_VERIFIABLE",checks};
 }
 const unknown=Object.keys(criteria).filter(key=>!ALLOWED.has(key));
 if(unknown.length) return {status:"needs_human_review",reason:"UNSUPPORTED_CRITERIA",unsupported:unknown,checks};
 const text=body;
 let parsed=null;
 try { parsed=JSON.parse(body); } catch {}
 if(criteria.required_fields!==undefined) {
  if(!Array.isArray(criteria.required_fields) || !parsed || !isObject(parsed)) return {status:"failed",reason:"REQUIRED_FIELDS_NEED_JSON_OBJECT",checks:[...checks,{check:"required_fields",passed:false}]};
  const missing=criteria.required_fields.filter(key=>typeof key!=="string" || !(key in parsed) || parsed[key]===null || parsed[key]==="");
  checks.push({check:"required_fields",passed:missing.length===0,missing});
  if(missing.length) return {status:"failed",reason:"REQUIRED_FIELDS_MISSING",checks};
 }
 if(criteria.contains!==undefined) {
  if(!Array.isArray(criteria.contains)) return {status:"failed",reason:"INVALID_CONTAINS_CRITERION",checks};
  const missing=criteria.contains.filter(term=>typeof term!=="string" || !text.includes(term));
  checks.push({check:"contains",passed:missing.length===0,missing});
  if(missing.length) return {status:"failed",reason:"REQUIRED_TEXT_MISSING",checks};
 }
 if(criteria.min_length!==undefined) {
  const passed=Number.isInteger(criteria.min_length)&&text.length>=criteria.min_length;
  checks.push({check:"min_length",passed,actual:text.length,expected:criteria.min_length});
  if(!passed) return {status:"failed",reason:"MIN_LENGTH_NOT_MET",checks};
 }
 if(criteria.max_length!==undefined) {
  const passed=Number.isInteger(criteria.max_length)&&text.length<=criteria.max_length;
  checks.push({check:"max_length",passed,actual:text.length,expected:criteria.max_length});
  if(!passed) return {status:"failed",reason:"MAX_LENGTH_EXCEEDED",checks};
 }
 if(criteria.valid_urls===true) {
  const urls=[...text.matchAll(/https?:\/\/[^\s)\]}>]+/g)].map(x=>x[0].replace(/[.,;]+$/,""));
  const invalid=urls.filter(url=>{try{const u=new URL(url);return !["http:","https:"].includes(u.protocol)||!u.hostname.includes(".")}catch{return true}});
  checks.push({check:"valid_urls",passed:urls.length>0&&invalid.length===0,count:urls.length,invalid});
  if(!urls.length||invalid.length) return {status:"failed",reason:"URL_VALIDATION_FAILED",checks};
 }
 if(criteria.citations_required===true) {
  const passed=/https?:\/\/|\[[^\]]+\]\([^\)]+\)/.test(text);
  checks.push({check:"citations_required",passed});
  if(!passed) return {status:"failed",reason:"CITATIONS_MISSING",checks};
 }
 return {status:"passed",reason:"ALL_DETERMINISTIC_CHECKS_PASSED",checks};
}
