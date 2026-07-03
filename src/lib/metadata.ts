import * as cheerio from "cheerio";
import dns from "node:dns/promises";
import net from "node:net";

export interface FetchedMetadata {
  url: string;
  title: string;
  author: string | null;
  siteName: string | null;
  publishedDate: string | null;
  description: string | null;
  imageUrl: string | null;
}

export class UnsafeUrlError extends Error {}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 0) return true;
    return false;
  }
  // IPv6: loopback, link-local, unique local
  const lower = ip.toLowerCase();
  return (
    lower === "::1" ||
    lower.startsWith("fe80:") ||
    lower.startsWith("fc") ||
    lower.startsWith("fd")
  );
}

async function assertSafeUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new UnsafeUrlError("Not a valid URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new UnsafeUrlError("Only http/https URLs are supported");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".local")) {
    throw new UnsafeUrlError("Local addresses are not allowed");
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new UnsafeUrlError("Private addresses are not allowed");
    return parsed;
  }
  const records = await dns.lookup(hostname, { all: true });
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new UnsafeUrlError("This URL resolves to a private address");
    }
  }
  return parsed;
}

function meta($: cheerio.CheerioAPI, ...names: string[]): string | null {
  for (const name of names) {
    const byProperty = $(`meta[property="${name}"]`).attr("content");
    if (byProperty) return byProperty.trim();
    const byName = $(`meta[name="${name}"]`).attr("content");
    if (byName) return byName.trim();
  }
  return null;
}

export async function validateUrl(rawUrl: string): Promise<URL> {
  return assertSafeUrl(rawUrl);
}

export function fallbackMetadata(url: URL): FetchedMetadata {
  const siteName = url.hostname.replace(/^www\./, "");
  return {
    url: url.toString(),
    title: siteName,
    author: null,
    siteName,
    publishedDate: null,
    description: null,
    imageUrl: null,
  };
}

export async function fetchMetadata(rawUrl: string): Promise<FetchedMetadata> {
  const url = await assertSafeUrl(rawUrl);

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; StashBot/1.0; +https://vercel.com)",
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      throw new Error("That site took too long to respond. Try again, or check the URL.");
    }
    throw new Error("Could not reach that URL");
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch page (status ${res.status})`);
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html")) {
    throw new Error("URL did not return an HTML page");
  }

  // Re-validate the final URL in case of redirects to a private host.
  await assertSafeUrl(res.url);

  const html = await res.text();
  const $ = cheerio.load(html);

  const title =
    meta($, "og:title", "twitter:title") ||
    $("title").first().text().trim() ||
    url.hostname;

  const description = meta($, "og:description", "twitter:description", "description");
  const imageRaw = meta($, "og:image", "twitter:image");
  const imageUrl = imageRaw ? new URL(imageRaw, url).toString() : null;
  const siteName = meta($, "og:site_name") || url.hostname.replace(/^www\./, "");
  const author = meta($, "author", "article:author", "twitter:creator");
  const publishedDate = meta(
    $,
    "article:published_time",
    "og:article:published_time",
    "publish-date",
    "date"
  );

  return {
    url: url.toString(),
    title,
    author,
    siteName,
    publishedDate,
    description,
    imageUrl,
  };
}
