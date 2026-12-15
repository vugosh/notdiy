// Short request codes are references. Only the private token grants access.
export function isRequestAccessToken(value: string) {
  return /^[a-f0-9]{32}$/i.test(value);
}
export function requestAccessPath(email: string, token: string) {
  return "/track#" + new URLSearchParams({email,access:token}).toString();
}
export function readRequestAccess(fragment: string) {
  const params = new URLSearchParams(fragment.replace(/^#/, ""));
  const email = params.get("email") || "", token = params.get("access") || "";
  return email && isRequestAccessToken(token) ? {email,tracking_number:token} : null;
}

export const REQUEST_ACCESS_SESSION_KEY='notdiy:request-access:v1';
export function cachedRequestAccess(raw:string|null,now=Date.now()) {
  try {
    const saved=JSON.parse(raw||'null');
    if(!saved||typeof saved.email!=='string'||!saved.email||typeof saved.tracking_number!=='string'||!isRequestAccessToken(saved.tracking_number)||typeof saved.expires_at!=='number'||saved.expires_at<=now)return null;
    return {email:saved.email,tracking_number:saved.tracking_number};
  }catch{return null;}
}
