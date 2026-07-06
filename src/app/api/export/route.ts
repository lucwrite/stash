import { NextRequest, NextResponse } from "next/server";
import {
  getExportItems,
  buildExcelBuffer,
  buildAiPromptText,
  buildPdfBuffer,
  buildReferenceListPdf,
  type CitationStyle,
} from "@/lib/export";

const FORMATS = ["xlsx", "ai-prompt", "pdf", "reference-list"] as const;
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
  const tag = searchParams.get("tag")?.trim() || null;

  if (!format || !FORMATS.includes(format)) {
    return NextResponse.json(
      { error: `format must be one of: ${FORMATS.join(", ")}` },
      { status: 400 }
    );
  }

  const items = await getExportItems(tag);
  const baseName = `stash-export-${tag ? slugify(tag) : "all"}`;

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
    const text = buildAiPromptText(items, tag);
    return new NextResponse(text, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}-ai-prompt.txt"`,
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
    const buffer = await buildReferenceListPdf(items, tag, style);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${baseName}-references-${style}.pdf"`,
      },
    });
  }

  const buffer = await buildPdfBuffer(items, tag);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${baseName}.pdf"`,
    },
  });
}
