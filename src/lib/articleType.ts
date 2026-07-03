export type ArticleType = "academic" | "video" | "code" | "social" | "document" | "news" | "article";

const ACADEMIC_HOSTS = [
  "arxiv.org",
  "ncbi.nlm.nih.gov",
  "doi.org",
  "jstor.org",
  "springer.com",
  "sciencedirect.com",
  "nature.com",
  "ieee.org",
  "acm.org",
  "researchgate.net",
  "ssrn.com",
  "biorxiv.org",
  "tandfonline.com",
  "wiley.com",
];

const VIDEO_HOSTS = ["youtube.com", "youtu.be", "vimeo.com", "twitch.tv", "tiktok.com"];

const CODE_HOSTS = ["github.com", "gitlab.com", "npmjs.com", "stackoverflow.com", "bitbucket.org"];

const SOCIAL_HOSTS = [
  "twitter.com",
  "x.com",
  "reddit.com",
  "news.ycombinator.com",
  "threads.net",
  "mastodon.social",
  "facebook.com",
  "linkedin.com",
];

const NEWS_HOSTS = [
  "nytimes.com",
  "bbc.com",
  "bbc.co.uk",
  "cnn.com",
  "reuters.com",
  "apnews.com",
  "theguardian.com",
  "washingtonpost.com",
  "wsj.com",
  "npr.org",
  "bloomberg.com",
  "axios.com",
  "politico.com",
];

function hostMatches(hostname: string, list: string[]): boolean {
  return list.some((h) => hostname === h || hostname.endsWith(`.${h}`));
}

export function detectArticleType(item: { url: string; siteName: string | null }): ArticleType {
  let hostname = "";
  try {
    hostname = new URL(item.url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    hostname = (item.siteName || "").toLowerCase();
  }

  if (/\.pdf($|\?)/i.test(item.url)) return "document";
  if (hostMatches(hostname, VIDEO_HOSTS)) return "video";
  if (hostMatches(hostname, CODE_HOSTS)) return "code";
  if (hostMatches(hostname, SOCIAL_HOSTS)) return "social";
  if (hostname.includes("journals.") || hostname.endsWith(".edu") || hostMatches(hostname, ACADEMIC_HOSTS)) {
    return "academic";
  }
  if (hostMatches(hostname, NEWS_HOSTS)) return "news";
  return "article";
}

function sourceSlug(item: { url: string; siteName: string | null }): string | null {
  let hostname = "";
  try {
    hostname = new URL(item.url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    hostname = (item.siteName || "").toLowerCase().trim();
  }
  if (!hostname) return null;
  const parts = hostname.split(".");
  const label = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
  return label || null;
}

export function autoTags(item: { url: string; siteName: string | null }): string[] {
  const tags: string[] = [detectArticleType(item)];
  const source = sourceSlug(item);
  if (source && source !== tags[0]) tags.push(source);
  return tags;
}
