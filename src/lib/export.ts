import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { items as itemsTable } from "@/db/schema";
import type { Item } from "@/db/schema";
import {
  formatCitation,
  formatCitationAPA,
  formatCitationMLA,
  formatCitationChicago,
  formatCitationHarvard,
  getReferenceSortKey,
} from "@/lib/citation";

export async function getExportItems(tag: string | null): Promise<Item[]> {
  const db = getDb();
  const all = await db.select().from(itemsTable).orderBy(desc(itemsTable.createdAt));
  if (!tag) return all;
  const needle = tag.trim().toLowerCase();
  return all.filter((item) => item.tags.includes(needle));
}

function formatDate(value: string | Date | null): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString().slice(0, 10);
}

export function scopeLabel(tag: string | null): string {
  return tag ? `tagged "${tag}"` : "all items";
}

// --- Excel ---

export async function buildExcelBuffer(items: Item[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Stash";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Stash Export");
  sheet.columns = [
    { header: "Title", key: "title", width: 40 },
    { header: "URL", key: "url", width: 45 },
    { header: "Author", key: "author", width: 18 },
    { header: "Site", key: "siteName", width: 20 },
    { header: "Published", key: "publishedDate", width: 14 },
    { header: "Tags", key: "tags", width: 25 },
    { header: "Saved", key: "createdAt", width: 14 },
    { header: "Description", key: "description", width: 60 },
  ];
  sheet.getRow(1).font = { bold: true };

  for (const item of items) {
    sheet.addRow({
      title: item.title,
      url: item.url,
      author: item.author ?? "",
      siteName: item.siteName ?? "",
      publishedDate: formatDate(item.publishedDate),
      tags: item.tags.join(", "),
      createdAt: formatDate(item.createdAt),
      description: item.description ?? "",
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

// --- AI Prompt ---

export function buildAiPromptText(items: Item[], tag: string | null): string {
  const label = scopeLabel(tag);
  const header = [
    `# Stash Export — ${label} (${items.length} item${items.length === 1 ? "" : "s"})`,
    "",
    `Write an **annotated bibliography** from the sources below: for each one, print its citation exactly as given, followed by a concise annotation (3-5 sentences) summarizing the source's content and scope and noting its relevance or quality. Base each annotation only on that source's description below — don't invent details you don't have. If a source has no description, say so rather than guessing. Alphabetize by author (or title if no author), matching standard bibliography conventions.`,
    "",
    "(Need a plain reference list with no annotations instead? Stash has a dedicated Reference List export — APA, MLA, Chicago, or Harvard — that doesn't require an AI at all.)",
    "",
    "Use only the sources listed below.",
    "",
    "---",
    "",
    "## Sources",
    "",
  ].join("\n");

  const body = items
    .map((item, i) => {
      const lines = [
        `### [${i + 1}] ${item.title}`,
        `- Citation: ${formatCitation(item)}`,
        item.tags.length ? `- Tags: ${item.tags.join(", ")}` : null,
        "",
        item.description ?? "_(no description captured)_",
      ].filter((line): line is string => line !== null);
      return lines.join("\n");
    })
    .join("\n\n");

  return `${header}${body}\n`;
}

// --- PDF ---

const PAGE_MARGIN = 50;
const PAGE_WIDTH = 612; // US Letter
const PAGE_HEIGHT = 792;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function buildPdfBuffer(items: Item[], tag: string | null): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - PAGE_MARGIN;

  function newPage() {
    page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - PAGE_MARGIN;
  }

  function ensureSpace(height: number) {
    if (y - height < PAGE_MARGIN) newPage();
  }

  function drawLine(text: string, font: PDFFont, size: number, color = rgb(0, 0, 0), gap = 4) {
    for (const line of wrapText(text, font, size, CONTENT_WIDTH)) {
      ensureSpace(size + gap);
      page.drawText(line, { x: PAGE_MARGIN, y, size, font, color });
      y -= size + gap;
    }
  }

  drawLine(`Stash Export — ${scopeLabel(tag)}`, bold, 18, rgb(0, 0, 0), 10);
  drawLine(`${items.length} item${items.length === 1 ? "" : "s"} · generated ${formatDate(new Date())}`, regular, 10, rgb(0.4, 0.4, 0.4), 20);

  items.forEach((item, i) => {
    ensureSpace(30);
    drawLine(`${i + 1}. ${item.title}`, bold, 12, rgb(0, 0, 0), 6);
    drawLine(item.url, regular, 9, rgb(0.1, 0.3, 0.7), 4);

    const metaParts = [
      item.author,
      item.siteName,
      item.publishedDate ? formatDate(item.publishedDate) : null,
      `saved ${formatDate(item.createdAt)}`,
    ].filter(Boolean);
    if (metaParts.length) drawLine(metaParts.join(" · "), regular, 9, rgb(0.4, 0.4, 0.4), 6);

    if (item.description) drawLine(item.description, regular, 10, rgb(0.15, 0.15, 0.15), 4);
    if (item.tags.length) drawLine(`Tags: ${item.tags.join(", ")}`, regular, 9, rgb(0.1, 0.5, 0.4), 4);

    y -= 12;
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

// --- Reference list ---

export type CitationStyle = "apa" | "mla" | "chicago" | "harvard";

const CITATION_FORMATTERS: Record<CitationStyle, (item: Item) => string> = {
  apa: formatCitationAPA,
  mla: formatCitationMLA,
  chicago: formatCitationChicago,
  harvard: formatCitationHarvard,
};

const CITATION_STYLE_LABELS: Record<CitationStyle, string> = {
  apa: "APA",
  mla: "MLA",
  chicago: "Chicago",
  harvard: "Harvard",
};

const REFERENCE_HANGING_INDENT = 28;
const REFERENCE_FONT_SIZE = 11;
const REFERENCE_LINE_GAP = 5;

export async function buildReferenceListPdf(
  items: Item[],
  tag: string | null,
  style: CitationStyle
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - PAGE_MARGIN;

  function newPage() {
    page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - PAGE_MARGIN;
  }
  function ensureSpace(height: number) {
    if (y - height < PAGE_MARGIN) newPage();
  }

  const styleLabel = CITATION_STYLE_LABELS[style];
  ensureSpace(16);
  page.drawText(`Reference List (${styleLabel}) — ${scopeLabel(tag)}`, {
    x: PAGE_MARGIN,
    y,
    size: 16,
    font: bold,
  });
  y -= 16 + 8;
  ensureSpace(10);
  page.drawText(`${items.length} source${items.length === 1 ? "" : "s"} · generated ${formatDate(new Date())}`, {
    x: PAGE_MARGIN,
    y,
    size: 10,
    font: regular,
    color: rgb(0.4, 0.4, 0.4),
  });
  y -= 10 + 22;

  const formatCitationForStyle = CITATION_FORMATTERS[style];
  const sorted = [...items].sort((a, b) => getReferenceSortKey(a).localeCompare(getReferenceSortKey(b)));

  sorted.forEach((item) => {
    const citation = formatCitationForStyle(item);
    const words = citation.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = "";
    let maxWidth = CONTENT_WIDTH;
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (regular.widthOfTextAtSize(candidate, REFERENCE_FONT_SIZE) > maxWidth && current) {
        lines.push(current);
        current = word;
        maxWidth = CONTENT_WIDTH - REFERENCE_HANGING_INDENT;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);

    ensureSpace((REFERENCE_FONT_SIZE + REFERENCE_LINE_GAP) * lines.length + 10);
    lines.forEach((line, i) => {
      page.drawText(line, {
        x: PAGE_MARGIN + (i === 0 ? 0 : REFERENCE_HANGING_INDENT),
        y,
        size: REFERENCE_FONT_SIZE,
        font: regular,
        color: rgb(0, 0, 0),
      });
      y -= REFERENCE_FONT_SIZE + REFERENCE_LINE_GAP;
    });
    y -= 10;
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}
