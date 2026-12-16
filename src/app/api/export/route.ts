import { NextRequest, NextResponse } from "next/server";
import {
  getExportItems,
  getCollectionName,
  buildExcelBuffer,
  buildAiPromptText,
  buildPdfBuffer,
  buildReferenceListPdf,
  buildBibTeXText,
  buildRISText,
  type CitationStyle,
} from "@/lib/export";

const FORMATS = ["xlsx", "ai-prompt", "pdf", "reference-list", "bibtex", "ris"] as const;
type Format = (typeof FORMATS)[number];
const CITATION_STYLES = ["apa", "mla", "chicago", "harvard"] as const;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "export";
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") as Format | null;

  if (!format || !FORMATS.includes(format)) {
    return NextResponse.json(
      { error: `format must be one of: ${FORMATS.join(", ")}` },
      { status: 400 }
    );
  }

  // Absent entirely means "all items" (the UI's default scope); present but
  // invalid must error rather than silently falling back to "all items" —
  // otherwise a malformed/stale collectionId quietly exports the whole
  // stash instead of the one collection the caller asked for.
  const collectionIdParam = searchParams.get("collectionId");
  let collectionId: number | null = null;
  if (collectionIdParam !== null) {
    const parsed = Number(collectionIdParam);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return NextResponse.json({ error: "collectionId must be a positive integer" }, { status: 400 });
    }
    collectionId = parsed;
  }

  const tag = searchParams.get("tag");

  const [items, collectionName] = await Promise.all([getExportItems(collectionId, tag), getCollectionName(collectionId)]);
  const baseName = `stash-export-${collectionName ? slugify(collectionName) : "all"}`;

  if (format === "xlsx") {
    const buffer = await buildExcelBuffer(items);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${baseName}.xlsx"`,
      },
    });
  }

  if (format === "ai-prompt") {
    const text = buildAiPromptText(items, collectionName);
    return new NextResponse(text, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}-ai-prompt.txt"`,
      },
    });
  }

  if (format === "bibtex") {
    const text = buildBibTeXText(items);
    return new NextResponse(text, {
      headers: {
        "Content-Type": "application/x-bibtex; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}.bib"`,
      },
    });
  }

  if (format === "ris") {
    const text = buildRISText(items);
    return new NextResponse(text, {
      headers: {
        "Content-Type": "application/x-research-info-systems; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}.ris"`,
      },
    });
  }

  if (format === "reference-list") {
    const styleParam = searchParams.get("style");
    if (!styleParam || !CITATION_STYLES.includes(styleParam as CitationStyle)) {
      return NextResponse.json(
        { error: `style must be one of: ${CITATION_STYLES.join(", ")}` },
        { status: 400 }
      );
    }
    const style = styleParam as CitationStyle;
    const buffer = await buildReferenceListPdf(items, collectionName, style);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${baseName}-references-${style}.pdf"`,
      },
    });
  }

  const buffer = await buildPdfBuffer(items, collectionName);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${baseName}.pdf"`,
    },
  });
}
