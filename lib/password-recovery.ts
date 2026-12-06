// A normal signed-in session must not be mistaken for a recovery link.
export function recoveryTokens(hash: string) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  if (params.get("error")) return { error: "This reset link is invalid or has expired. Please request a new one." };
  if (params.get("type") !== "recovery") return { error: "Open the password-reset link from your email to continue." };
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  if (!accessToken || !refreshToken) return { error: "This reset link is incomplete. Please request a new one." };
  return { accessToken, refreshToken };
}
export function passwordError(password: string, confirmation: string) {
  if (password.length < 8) return "Use at least 8 characters for your new password.";
  if (password !== confirmation) return "The passwords do not match.";
  return null;
}
