import { supabase } from "./supabaseClient";
export async function marketplace(
  action: string,
  body: Record<string, unknown> = {},
) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch("/api/marketplace", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(data.session
        ? { Authorization: "Bearer " + data.session.access_token }
        : {}),
    },
    body: JSON.stringify({ action, ...body }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}
