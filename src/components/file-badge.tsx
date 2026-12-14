import { kindOf, shortLabel, type FileKind } from "@/lib/formats";
import { cx } from "@/lib/cx";

const KIND_STYLES: Record<FileKind, string> = {
  pdf: "bg-[#f8dfd9] text-[#9c2f22]",
  document: "bg-[#dde8f6] text-[#22508c]",
  spreadsheet: "bg-[#dcefe2] text-[#1f6a42]",
  presentation: "bg-[#fbe5cf] text-[#a04e0c]",
  image: "bg-[#ece2f6] text-[#673a9a]",
  audio: "bg-[#fbe0ec] text-[#9a2c5e]",
  video: "bg-[#dfe3f8] text-[#3a3f9c]",
  data: "bg-[#e3ecd6] text-[#4a6417]",
  markup: "bg-[#d9eeee] text-[#17666a]",
  archive: "bg-[#efe6d2] text-[#75591a]",
  other: "bg-paper-deep text-muted",
};

/** Gekleurd blokje met de extensie, zodat het bestandstype in één oogopslag duidelijk is. */
export function FileBadge({ ext, size = "md" }: { ext: string; size?: "sm" | "md" }) {
  const label = shortLabel(ext);
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-lg font-mono font-semibold tracking-tight uppercase",
        size === "md" ? "size-10 text-[10.5px]" : "size-8 text-[9px]",
        KIND_STYLES[kindOf(ext)],
      )}
    >
      {label.length > 4 ? label.slice(0, 4) : label}
    </span>
  );
}
