// Persist only bounded, known diagnostic codes, never raw errors, URLs or credentials.
const terminalCodes=new Set([
 "LOCAL_JOB_SCOPE_INVALID","PROSPECT_NOT_ACTIVE","PROSPECT_WEBSITE_CHANGED","SECURE_REPORT_LINK_MISSING",
 "INVALID_AUDIT_URL","ERR_INVALID_URL","PRIVATE_AUDIT_URL","INVALID_REDIRECT","TOO_MANY_REDIRECTS",
 "AUDIT_RESPONSE_TOO_LARGE","PREVIEW_TOO_LARGE",
]);
const knownCodes=new Set([
 ...terminalCodes,"AUDIT_FETCH_TIMEOUT","LOCAL_AUDIT_COMMIT_UNCONFIRMED","JOB_LEASE_LOST",
 "ENOTFOUND","EAI_AGAIN","ECONNREFUSED","ECONNRESET","ETIMEDOUT","EHOSTUNREACH","ENETUNREACH",
 "CERT_HAS_EXPIRED","DEPTH_ZERO_SELF_SIGNED_CERT","SELF_SIGNED_CERT_IN_CHAIN","UNABLE_TO_VERIFY_LEAF_SIGNATURE","ERR_TLS_CERT_ALTNAME_INVALID",
]);
export function classifyLocalAuditFailure(error,stage){
 const message=typeof error?.message==="string"?error.message:"";
 const known=[error?.code,message].find(code=>knownCodes.has(code));
 const status=typeof error?.statusCode==="number"&&Number.isInteger(error.statusCode)&&error.statusCode>=400&&error.statusCode<=599?error.statusCode:undefined;
 if(known)return {code:known,statusCode:terminalCodes.has(known)?422:status};
 const http=message.match(/^The website returned HTTP ([45]\d\d) and could not be analysed\.$/);
 if(http){const actual=Number(http[1]);return {code:"WEBSITE_HTTP_"+actual,statusCode:status??(actual===429||actual>=500?503:422)};}
 if(message==="The submitted URL did not return a website page.")return {code:"WEBSITE_NOT_HTML",statusCode:422};
 if(message==="The website page is too large to analyse safely.")return {code:"AUDIT_RESPONSE_TOO_LARGE",statusCode:422};
 if(message==="The website returned no analysable HTML or exceeded the audit limit.")return {code:"WEBSITE_EMPTY_OR_TOO_LARGE",statusCode:422};
 if(stage==="prospect_lookup")return {code:"LOCAL_PROSPECT_LOOKUP_FAILED",statusCode:undefined};
 if(stage==="publish")return {code:"LOCAL_AUDIT_COMMIT_UNCONFIRMED",statusCode:undefined};
 if(status===422)return {code:"WEBSITE_UNANALYSABLE",statusCode:422};
 if(status===503)return {code:"WEBSITE_TEMPORARILY_UNAVAILABLE",statusCode:503};
 return {code:stage==="validate_url"?"WEBSITE_ADDRESS_CHECK_FAILED":stage==="design"?"LOCAL_DESIGN_FAILED":"LOCAL_AUDIT_UNEXPECTED_ERROR",statusCode:status};
}
