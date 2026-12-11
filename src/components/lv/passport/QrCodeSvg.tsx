// Genuine ISO/IEC 18004 QR code renderer built directly from the qrcode matrix.
// Renders strictly when a real non-empty share URL is supplied — never decorative.
import { useMemo } from "react";
import QRCode from "qrcode";
import { useT } from "@/lib/i18n";

export function QrCodeSvg({
  value,
  size = 160,
  className,
}: {
  value: string;
  size?: number;
  className?: string;
}) {
  const t = useT();

  const matrix = useMemo(() => {
    const clean = value.trim();
    if (!clean) return null;
    try {
      const qr = QRCode.create(clean, { errorCorrectionLevel: "M" });
      const count = qr.modules.size;
      const parts: string[] = [];
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.modules.get(r, c)) {
            parts.push(`M${c},${r}h1v1h-1z`);
          }
        }
      }
      return { count, path: parts.join("") };
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) return null;
  const margin = 2;
  const viewSize = matrix.count + margin * 2;

  return (
    <svg
      role="img"
      aria-label={t("გაზიარებული ენის პასპორტის QR კოდი")}
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={viewSize} height={viewSize} fill="#ffffff" rx={1} />
      <g transform={`translate(${margin}, ${margin})`}>
        <path d={matrix.path} fill="#111116" />
      </g>
    </svg>
  );
}
