/** A code as a picture a scanner reads: dark squares on white in every look and theme, drawn as one path. */
import qrcode from "qrcode-generator";
import { useMemo } from "react";

/** The white edge a scanner needs around the code, in squares. */
const EDGE = 4;

export function Qr({ text, label, size = 240 }: { text: string; label: string; size?: number }) {
  const { d, side } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text, "Byte");
    qr.make();
    const n = qr.getModuleCount();
    let path = "";
    for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) if (qr.isDark(r, c)) path += `M${String(c + EDGE)} ${String(r + EDGE)}h1v1h-1z`;
    return { d: path, side: n + EDGE * 2 };
  }, [text]);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${String(side)} ${String(side)}`} width={size} height={size} shapeRendering="crispEdges" style={{ display: "block", maxWidth: "100%", borderRadius: 8 }}>
      <rect width={side} height={side} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
