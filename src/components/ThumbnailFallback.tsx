import type { ArticleType } from "@/lib/articleType";

const ICONS: Record<ArticleType, React.ReactNode> = {
  academic: (
    <path
      d="M12 3 1 8l11 5 9-4.09V17h2V8L12 3Zm0 9.18L4.94 9.09 12 6l7.06 3.09L12 12.18ZM5 13.18v3.64c0 .73.53 1.36 1.29 1.68C7.68 19.14 9.72 20 12 20s4.32-.86 5.71-1.5c.76-.32 1.29-.95 1.29-1.68v-3.64l-7 3.18-7-3.18Z"
      fill="currentColor"
    />
  ),
  video: (
    <path
      d="M8 6.82v10.36c0 .8.87 1.29 1.55.87l8.16-5.18a1 1 0 0 0 0-1.74L9.55 5.95A1 1 0 0 0 8 6.82Z"
      fill="currentColor"
    />
  ),
  code: (
    <path
      d="m9.4 16.6-4.6-4.6 4.6-4.6L8 6l-6 6 6 6 1.4-1.4Zm5.2 0L19.2 12l-4.6-4.6L16 6l6 6-6 6-1.4-1.4Z"
      fill="currentColor"
    />
  ),
  social: (
    <path
      d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8l-4.4 3.3A.5.5 0 0 1 3 20V5a1 1 0 0 1 1-1Zm3 5h10v2H7V9Zm0 4h7v2H7v-2Z"
      fill="currentColor"
    />
  ),
  news: (
    <path
      d="M4 5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v3h4a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5Zm10 1H6v12a.5.5 0 0 0 .5.5H18a.5.5 0 0 0 .5-.5V10h-3a1 1 0 0 1-1-1V6ZM7 8h5v2H7V8Zm0 4h9v1.5H7V12Zm0 3h9v1.5H7V15Z"
      fill="currentColor"
    />
  ),
  document: (
    <path
      d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm7 1.5V8a1 1 0 0 0 1 1h4.5L13 3.5ZM8 12h8v1.5H8V12Zm0 3.5h8V17H8v-1.5ZM8 8.5h3V10H8V8.5Z"
      fill="currentColor"
    />
  ),
  article: (
    <path
      d="M5 3h11a1 1 0 0 1 1 1v2h2a1 1 0 0 1 1 1v11.5A2.5 2.5 0 0 1 17.5 21H6a3 3 0 0 1-3-3V4a1 1 0 0 1 1-1Zm12 5v9.5a.5.5 0 0 0 1 0V8h-1ZM5 5v13a1 1 0 0 0 1 1h9V5H5Zm2 3h6v1.5H7V8Zm0 3h6v1.5H7V11Zm0 3h4v1.5H7V14Z"
      fill="currentColor"
    />
  ),
};

export default function ThumbnailFallback({ type }: { type: ArticleType }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-400 to-indigo-500">
      <svg viewBox="0 0 24 24" className="h-10 w-10 text-white/90" aria-hidden>
        {ICONS[type]}
      </svg>
    </div>
  );
}
