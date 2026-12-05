"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import rough from "roughjs";
import { getStroke } from "perfect-freehand";
import { ArrowUpRight, Circle, Copy, Download, Pencil, Square, Trash2, Undo2 } from "lucide-react";

type Tool = "pen" | "rect" | "ellipse" | "arrow";
type Pt = [number, number, number];
export interface Shape { tool: Tool; color: string; seed: number; points: Pt[] }
const W = 1200, H = 640;
const COLORS = [["Ink", "#14183a"], ["Cobalt", "#2742d6"], ["Coral", "#e5484d"], ["Mint", "#12936b"]] as const;
const TOOLS = [["pen", Pencil], ["rect", Square], ["ellipse", Circle], ["arrow", ArrowUpRight]] as const;
const STARTER: Shape[] = [
  { tool: "rect", color: "#2742d6", seed: 3, points: [[120, 220, 0.5], [390, 370, 0.5]] },
  { tool: "arrow", color: "#14183a", seed: 8, points: [[410, 295, 0.5], [700, 295, 0.5]] },
  { tool: "ellipse", color: "#e5484d", seed: 5, points: [[720, 210, 0.5], [1050, 385, 0.5]] },
];

function paint(canvas: HTMLCanvasElement, shapes: Shape[]) {
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  const rc = rough.canvas(canvas);
  for (const s of shapes) {
    const [x1, y1] = s.points[0], [x2, y2] = s.points[s.points.length - 1];
    const o = { stroke: s.color, strokeWidth: 2.5, roughness: 1.6, seed: s.seed };
    if (s.tool === "pen") {
      const outline = getStroke(s.points, { size: 8, thinning: 0.6, smoothing: 0.5 });
      if (!outline.length) continue;
      ctx.beginPath();
      outline.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath(); ctx.fillStyle = s.color; ctx.fill();
    } else if (s.tool === "rect") rc.rectangle(x1, y1, x2 - x1, y2 - y1, { ...o, fill: s.color + "22", fillStyle: "hachure" });
    else if (s.tool === "ellipse") rc.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1), Math.abs(y2 - y1), o);
    else {
      const a = Math.atan2(y2 - y1, x2 - x1);
      rc.line(x1, y1, x2, y2, o);
      for (const d of [-0.5, 0.5]) rc.line(x2, y2, x2 - 22 * Math.cos(a + d), y2 - 22 * Math.sin(a + d), o);
    }
  }
}

export function Playground() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<string>(COLORS[0][1]);
  const [shapes, setShapes] = useState<Shape[]>(STARTER);
  const [draft, setDraft] = useState<Shape | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => paint(ref.current!, draft ? [...shapes, draft] : shapes), [shapes, draft]);

  const point = (e: PointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H, e.pressure || 0.5];
  };
  const finish = () => {
    if (draft && draft.points.length > 1) setShapes((s) => [...s, draft]);
    setDraft(null);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(shapes)); setNote("Copied scene JSON"); }
    catch { setNote("Copy was blocked. Allow clipboard access and try again."); }
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = ref.current!.toDataURL("image/png"); a.download = "scrawlkit.png"; a.click();
    setNote("Downloaded PNG");
  };

  return (
    <div className="sk-board">
      <div className="sk-toolbar" role="toolbar" aria-label="Drawing tools">
        {TOOLS.map(([id, Icon]) => (
          <button key={id} type="button" aria-label={id} title={id} aria-pressed={tool === id} onClick={() => setTool(id)}><Icon size={18} /></button>
        ))}
        <span className="sk-sep" />
        {COLORS.map(([name, c]) => (
          <button key={c} type="button" aria-label={name} title={name} aria-pressed={color === c} onClick={() => setColor(c)}><i style={{ background: c }} /></button>
        ))}
        <span className="sk-sep" />
        <button type="button" aria-label="Undo" title="Undo" disabled={!shapes.length} onClick={() => setShapes((s) => s.slice(0, -1))}><Undo2 size={18} /></button>
        <button type="button" aria-label="Clear board" title="Clear board" onClick={() => setShapes([])}><Trash2 size={18} /></button>
        <button type="button" aria-label="Copy scene JSON" title="Copy scene JSON" onClick={copy}><Copy size={18} /></button>
        <button type="button" aria-label="Download PNG" title="Download PNG" onClick={download}><Download size={18} /></button>
      </div>
      <canvas
        ref={ref} width={W} height={H} aria-label="Drawing board. Drag to draw."
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDraft({ tool, color, seed: 1 + Math.floor(Math.random() * 9999), points: [point(e)] });
        }}
        onPointerMove={(e) => {
          if (!draft) return;
          const p = point(e);
          setDraft((d) => d && { ...d, points: d.tool === "pen" ? [...d.points, p] : [d.points[0], p] });
        }}
        onPointerUp={finish} onPointerCancel={() => setDraft(null)}
      />
      <p className="sk-note" role="status">{note || (shapes.length ? `${shapes.length} shapes on the board` : "The board is empty. Pick a tool and drag.")}</p>
    </div>
  );
}
