// Validate before converting so mobile date pickers never surface a RangeError.
export function futureLocalTime(value:string,label:string,now=Date.now()) {
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value))throw new Error(`Choose a valid ${label}.`);
  const timestamp=new Date(value).getTime();
  if(!Number.isFinite(timestamp))throw new Error(`Choose a valid ${label}.`);
  if(timestamp<=now)throw new Error(`Choose a future ${label}.`);
  return new Date(timestamp).toISOString();
}
export function offerTimes(appointment:string,expiry:string,now=Date.now()) {
  const appointment_at=futureLocalTime(appointment,'appointment time',now);
  const expires_at=futureLocalTime(expiry,'offer expiry',now);
  if(expires_at>=appointment_at)throw new Error('The offer must expire before the appointment.');
  return {appointment_at,expires_at};
}
