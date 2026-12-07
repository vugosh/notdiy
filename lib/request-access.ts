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
