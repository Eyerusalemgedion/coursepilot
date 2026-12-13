import { Book, FileImage, FileText, GraduationCap, Link2, Shapes, SquarePlay, StickyNote, type LucideIcon } from "lucide-react";
import { FILE_TYPE_LABELS, formatBytes, isImageType, type DetectedType } from "@/lib/file-types";
import { RESOURCE_TYPE_LABELS, type ResourceTypeName } from "@/lib/resources";
import { cn } from "@/lib/utils";

// Plain preview tiles (ADR-037): an icon and colour per type, built from what is
// stored. No page, favicon or thumbnail is fetched, so saving a link tells no
// third party anything. Colours are existing text-on-tint pairs (DESIGN.md).
const STYLE: Record<ResourceTypeName, { icon: LucideIcon; tile: string }> = {
  LINK: { icon: Link2, tile: "bg-accent text-accent-foreground" },
  YOUTUBE: { icon: SquarePlay, tile: "bg-danger-soft text-danger" },
  BOOK: { icon: Book, tile: "bg-success-soft text-success" },
  COURSE: { icon: GraduationCap, tile: "bg-info-soft text-info" },
  NOTE: { icon: StickyNote, tile: "bg-warning-soft text-warning" },
  FILE: { icon: FileText, tile: "bg-secondary text-secondary-foreground" },
  OTHER: { icon: Shapes, tile: "bg-muted text-muted-foreground" },
};

/** The decorative type tile. The type is always also written as text nearby. */
export function ResourceTile({ type, mimeType, size = "md" }: { type: ResourceTypeName; mimeType?: string | null; size?: "sm" | "md" | "lg" }) {
  const { icon: TypeIcon, tile } = STYLE[type];
  const Icon = type === "FILE" && mimeType && isImageType(mimeType) ? FileImage : TypeIcon;
  const box = { sm: "size-8 rounded-lg", md: "size-11 rounded-xl", lg: "size-14 rounded-2xl" }[size];
  const glyph = { sm: "size-4", md: "size-5", lg: "size-7" }[size];
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center", box, tile)}>
      <Icon className={glyph} aria-hidden="true" />
    </span>
  );
}

/** "YouTube video · youtube.com", "Book · Marijn Haverbeke" or "PDF · 2.3 MB". */
export function resourceMeta(r: { type: ResourceTypeName; domain: string | null; author: string | null; file?: { mimeType: string; sizeBytes: number } | null }) {
  if (r.type === "FILE" && r.file) {
    return [FILE_TYPE_LABELS[r.file.mimeType as DetectedType] ?? RESOURCE_TYPE_LABELS.FILE, formatBytes(r.file.sizeBytes)].join(" · ");
  }
  return [RESOURCE_TYPE_LABELS[r.type], r.author, r.domain].filter(Boolean).join(" · ");
}
