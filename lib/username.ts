/** Supabase needs an email, so the username "team" becomes "team@ldboard.test". */
export function toEmail(username: string) {
  const name = username.trim();
  return name.includes("@") ? name : `${name}@ldboard.test`;
}
