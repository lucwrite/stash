// Login cookie check. The cookie holds a SHA-256 hash of SITE_PASSWORD, so it
// can't be forged without knowing the password, and changing the password
// signs everyone out. (Before this, the cookie was just "1", which anyone
// could set by hand.)
export async function gateToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`site-gate-v2:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function isAuthed(cookieValue: string | undefined): Promise<boolean> {
  const password = process.env.SITE_PASSWORD;
  if (!password || !cookieValue) return false;
  return safeEqual(cookieValue, await gateToken(password));
}
