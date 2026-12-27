// Export plumbing shared by the aurora studio and the optics shaders.

export type ExportKind = "image" | "video";
export type ExportSize = { label: string; width: number; height: number };

export const EXPORT_RESOLUTIONS: ExportSize[] = [
  { label: "Full HD", width: 1920, height: 1080 },
  { label: "QHD", width: 2560, height: 1440 },
  { label: "4K", width: 3840, height: 2160 },
  { label: "Square", width: 2048, height: 2048 },
  { label: "Phone", width: 1080, height: 1920 },
];

// ciarka.pl-<slug>-<w>x<h>-YYYY-MM-DD-HHMMSS.<ext>, local time. The size and
// the seconds keep two exports of the same picture apart.
export function stampedName(
  slug: string,
  size: { width: number; height: number },
  date: Date,
  ext: string,
): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const day = `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
  const time = `${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
  return `ciarka.pl-${slug}-${size.width}x${size.height}-${day}-${time}.${ext}`;
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  // Deferred: revoking in the same task can cancel the download in Safari.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
