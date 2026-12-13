// The public feed is an explicit allowlist, never a full customer record.
export type PublicRepair = { id:string; title:string; description:string; zip:string; created_at:string; media_urls:string[] };
export function isOpenPublicRepair(r:{title:string;description?:string;status?:string|null;job_status?:string|null}, blocked:Set<string>, id:string, offerCount:number) {
  return !blocked.has(id) && offerCount < 3 &&
    !['in_progress','completed','waiting_customer_confirmation','dispute','cancelled','canceled','closed','archived','deleted'].includes(r.job_status||'') &&
    !['cancelled','canceled','closed','archived','deleted','completed'].includes(r.status||'') &&
    !/\b(test|sandbox|demo)\b/i.test(r.title+' '+(r.description||''));
}
export function publicRepairText(value:string) {
  return value.replace(/https?:\/\/\S+|www\.\S+/gi,'[link hidden]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[email hidden]')
    .replace(/(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}/g,'[phone hidden]');
}
export function publicRepair(r:PublicRepair):PublicRepair {
  return {id:r.id,title:publicRepairText(r.title).slice(0,180),description:publicRepairText(r.description).slice(0,300),zip:r.zip,created_at:r.created_at,media_urls:(r.media_urls||[]).filter(u=>/^https:\/\//i.test(u)).slice(0,1)};
}
