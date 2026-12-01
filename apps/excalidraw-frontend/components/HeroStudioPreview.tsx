"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import rough from "roughjs";
import {
  MousePointer2,
  RectangleHorizontalIcon,
  Diamond,
  PencilLine,
  RotateCcw,
  Hand,
} from "lucide-react";

type HeroTool = "select" | "rect" | "diamond" | "pencil";
type FillStyle = "solid" | "hachure" | "cross-hatch";

interface HeroNode {
  id: string;
  type: "rect" | "diamond";
  label: string;
  sublabel: string;
  x: number;
  y: number;
  w: number;
  h: number;
  stroke: string;
  fill: string;
  fillStyle: FillStyle;
  roughness: number;
}

interface HeroStroke {
  points: [number, number][];
  stroke: string;
}

const INITIAL_NODES: HeroNode[] = [
  {
    id: "client",
    type: "rect",
    label: "Client",
    sublabel: "RoughJS",
    x: 250,
    y: 152,
    w: 124,
    h: 72,
    stroke: "#9ea4b3",
    fill: "rgba(242, 239, 233, 0.05)",
    fillStyle: "solid",
    roughness: 1.1,
  },
  {
    id: "hub",
    type: "diamond",
    label: "WS Hub",
    sublabel: "broadcast",
    x: 422,
    y: 128,
    w: 136,
    h: 120,
    stroke: "#7eb0ff",
    fill: "rgba(59, 118, 246, 0.22)",
    fillStyle: "hachure",
    roughness: 1.0,
  },
  {
    id: "store",
    type: "rect",
    label: "Postgres",
    sublabel: "shapes",
    x: 604,
    y: 152,
    w: 120,
    h: 72,
    stroke: "#9ea4b3",
    fill: "rgba(76, 195, 138, 0.14)",
    fillStyle: "cross-hatch",
    roughness: 1.1,
  },
];

const SWATCHES = [
  { label: "Cobalt", stroke: "#7eb0ff", fill: "rgba(59, 118, 246, 0.22)" },
  { label: "Chalk", stroke: "#f2efe9", fill: "rgba(242, 239, 233, 0.08)" },
  { label: "Mint", stroke: "#4cc38a", fill: "rgba(76, 195, 138, 0.18)" },
  { label: "Coral", stroke: "#e5484d", fill: "rgba(229, 72, 77, 0.18)" },
];

const CANVAS_W = 800;
const CANVAS_H = 420;

export function HeroStudioPreview() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<HeroTool>("select");
  const [nodes, setNodes] = useState<HeroNode[]>(INITIAL_NODES);
  const [strokes, setStrokes] = useState<HeroStroke[]>([]);
  const [selectedId, setSelectedId] = useState<string>("hub");
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number }>({ x: 490, y: 188 });
  const [isDirty, setIsDirty] = useState(false);

  const dragRef = useRef<{
    mode: "move" | "draw-shape" | "draw-pencil" | null;
    nodeId?: string;
    offsetX: number;
    offsetY: number;
    startX: number;
    startY: number;
    currentStroke?: [number, number][];
    draftShape?: HeroNode;
  }>({ mode: null, offsetX: 0, offsetY: 0, startX: 0, startY: 0 });

  const selectedNode = nodes.find((n) => n.id === selectedId) ?? nodes[0]!;

  const updateSelected = useCallback(
    (patch: Partial<HeroNode>) => {
      setIsDirty(true);
      setNodes((prev) =>
        prev.map((n) => (n.id === selectedId ? { ...n, ...patch } : n))
      );
    },
    [selectedId]
  );

  const handleReset = useCallback(() => {
    setNodes(INITIAL_NODES);
    setStrokes([]);
    setSelectedId("hub");
    setTool("select");
    setIsDirty(false);
  }, []);

  const drawScene = useCallback(
    (draftShape?: HeroNode, activeStroke?: [number, number][]) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = CANVAS_W * dpr;
      canvas.height = CANVAS_H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      const rc = rough.canvas(canvas);

      // Dynamic arrows between the first 3 core nodes
      const client = nodes.find((n) => n.id === "client");
      const hub = nodes.find((n) => n.id === "hub");
      const store = nodes.find((n) => n.id === "store");

      const drawArrow = (x1: number, y1: number, x2: number, y2: number) => {
        rc.line(x1, y1, x2, y2, { stroke: "#686f82", strokeWidth: 1.5, roughness: 0.9, seed: 7 });
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const head = 8;
        rc.line(
          x2,
          y2,
          x2 - head * Math.cos(angle - Math.PI / 6),
          y2 - head * Math.sin(angle - Math.PI / 6),
          { stroke: "#686f82", strokeWidth: 1.5, seed: 8 }
        );
        rc.line(
          x2,
          y2,
          x2 - head * Math.cos(angle + Math.PI / 6),
          y2 - head * Math.sin(angle + Math.PI / 6),
          { stroke: "#686f82", strokeWidth: 1.5, seed: 9 }
        );
      };

      if (client && hub) {
        drawArrow(client.x + client.w, client.y + client.h / 2, hub.x, hub.y + hub.h / 2);
      }
      if (hub && store) {
        drawArrow(hub.x + hub.w, hub.y + hub.h / 2, store.x, store.y + store.h / 2);
      }

      const renderNode = (node: HeroNode, idx: number) => {
        const opts = {
          stroke: node.stroke,
          strokeWidth: 1.6,
          roughness: node.roughness,
          fill: node.fill,
          fillStyle: node.fillStyle,
          hachureAngle: -41,
          hachureGap: 7,
          seed: idx + 11,
        };

        if (node.type === "rect") {
          rc.rectangle(node.x, node.y, node.w, node.h, opts);
        } else {
          const cx = node.x + node.w / 2;
          const cy = node.y + node.h / 2;
          rc.polygon(
            [
              [cx, node.y],
              [node.x + node.w, cy],
              [cx, node.y + node.h],
              [node.x, cy],
            ],
            opts
          );
        }

        if (node.label) {
          ctx.save();
          ctx.fillStyle = "#f2efe9";
          ctx.font = '500 13px "Geist", "Inter", sans-serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(node.label, node.x + node.w / 2, node.y + node.h / 2 - 8);

          ctx.fillStyle = node.id === selectedId ? "#7eb0ff" : "#686f82";
          ctx.font = '400 11px "JetBrains Mono", Consolas, monospace';
          ctx.fillText(node.sublabel, node.x + node.w / 2, node.y + node.h / 2 + 10);
          ctx.restore();
        }
      };

      nodes.forEach(renderNode);
      if (draftShape) {
        renderNode(draftShape, 99);
      }

      // Freehand strokes
      const renderStroke = (pts: [number, number][], strokeColor: string, seed: number) => {
        if (pts.length < 2) return;
        rc.curve(pts, { stroke: strokeColor, strokeWidth: 2, roughness: 0.6, seed });
      };
      strokes.forEach((s, i) => renderStroke(s.points, s.stroke, 200 + i));
      if (activeStroke) {
        renderStroke(activeStroke, "#7eb0ff", 299);
      }

      // Selection bounding box & corner handles
      const sel = nodes.find((n) => n.id === selectedId);
      if (sel) {
        ctx.save();
        ctx.strokeStyle = "#7eb0ff";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(sel.x - 6, sel.y - 6, sel.w + 12, sel.h + 12);
        ctx.setLineDash([]);
        const corners: [number, number][] = [
          [sel.x - 6, sel.y - 6],
          [sel.x + sel.w + 6, sel.y - 6],
          [sel.x - 6, sel.y + sel.h + 6],
          [sel.x + sel.w + 6, sel.y + sel.h + 6],
        ];
        for (const [cx, cy] of corners) {
          ctx.fillStyle = "#07080c";
          ctx.fillRect(cx - 4, cy - 4, 8, 8);
          ctx.strokeRect(cx - 4, cy - 4, 8, 8);
        }
        ctx.restore();
      }
    },
    [nodes, strokes, selectedId]
  );

  useEffect(() => {
    drawScene();
  }, [drawScene]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    const y = ((e.clientY - rect.top) / rect.height) * CANVAS_H;
    return [Math.round(x), Math.round(y)];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const [x, y] = toCanvasCoords(e);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === "select") {
      const hit = [...nodes]
        .reverse()
        .find((n) => x >= n.x - 6 && x <= n.x + n.w + 6 && y >= n.y - 6 && y <= n.y + n.h + 6);
      if (hit) {
        setSelectedId(hit.id);
        dragRef.current = {
          mode: "move",
          nodeId: hit.id,
          offsetX: x - hit.x,
          offsetY: y - hit.y,
          startX: x,
          startY: y,
        };
      }
    } else if (tool === "pencil") {
      dragRef.current = {
        mode: "draw-pencil",
        offsetX: 0,
        offsetY: 0,
        startX: x,
        startY: y,
        currentStroke: [[x, y]],
      };
    } else if (tool === "rect" || tool === "diamond") {
      dragRef.current = {
        mode: "draw-shape",
        offsetX: 0,
        offsetY: 0,
        startX: x,
        startY: y,
        draftShape: {
          id: `shape-${Date.now()}`,
          type: tool,
          label: "",
          sublabel: "",
          x,
          y,
          w: 1,
          h: 1,
          stroke: "#7eb0ff",
          fill: "rgba(59, 118, 246, 0.16)",
          fillStyle: "hachure",
          roughness: 1.1,
        },
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const [x, y] = toCanvasCoords(e);
    setCursorCoords({ x, y });

    const d = dragRef.current;
    if (!d.mode) return;

    if (d.mode === "move" && d.nodeId) {
      setIsDirty(true);
      const nextX = Math.max(16, Math.min(CANVAS_W - 140, x - d.offsetX));
      const nextY = Math.max(16, Math.min(CANVAS_H - 90, y - d.offsetY));
      setNodes((prev) =>
        prev.map((n) => (n.id === d.nodeId ? { ...n, x: nextX, y: nextY } : n))
      );
    } else if (d.mode === "draw-pencil" && d.currentStroke) {
      d.currentStroke.push([x, y]);
      drawScene(undefined, d.currentStroke);
    } else if (d.mode === "draw-shape" && d.draftShape) {
      d.draftShape = {
        ...d.draftShape,
        x: Math.min(d.startX, x),
        y: Math.min(d.startY, y),
        w: Math.max(12, Math.abs(x - d.startX)),
        h: Math.max(12, Math.abs(y - d.startY)),
      };
      drawScene(d.draftShape);
    }
  };

  const handlePointerUp = () => {
    const d = dragRef.current;
    if (d.mode === "draw-pencil" && d.currentStroke && d.currentStroke.length > 1) {
      setIsDirty(true);
      setStrokes((prev) => [...prev, { points: d.currentStroke!, stroke: "#7eb0ff" }]);
    } else if (d.mode === "draw-shape" && d.draftShape && d.draftShape.w > 18 && d.draftShape.h > 18) {
      setIsDirty(true);
      const created = d.draftShape;
      setNodes((prev) => [...prev, created]);
      setSelectedId(created.id);
      setTool("select");
    }
    dragRef.current = { mode: null, offsetX: 0, offsetY: 0, startX: 0, startY: 0 };
  };

  return (
    <div
      id="workspace"
      className="mt-12 relative rounded-2xl draft-surface p-3"
    >
      {/* Window Chrome */}
      <div className="flex items-center justify-between pb-3 px-2 border-b border-white/[0.08] mb-3 gap-3">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
          <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
          <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
          <span className="hidden sm:inline-block ml-2 px-2.5 py-1 rounded-md bg-[#07080c] text-xs text-[#9ea4b3] font-mono border border-white/[0.08]">
            draftboard.app/canvas/system-architecture
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono tabular-nums text-[#686f82]">
            X {cursorCoords.x} · Y {cursorCoords.y}
          </span>
          {isDirty && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#181b24] hover:bg-[#222633] border border-white/[0.08] text-xs text-[#f2efe9] transition-colors cursor-pointer"
            >
              <RotateCcw size={12} strokeWidth={1.5} />
              <span>Reset</span>
            </button>
          )}
          <kbd className="draft-keycap px-1.5 py-0.5 text-xs hidden sm:inline-block">⌘K</kbd>
        </div>
      </div>

      {/* Interactive Canvas Surface */}
      <div className="relative w-full h-[440px] sm:h-[480px] bg-[#07080c] rounded-xl border border-white/[0.08] overflow-hidden select-none">
        <div className="absolute inset-0 draft-grid opacity-60 pointer-events-none" />

        {/* Architectural corner registration marks */}
        <span className="absolute top-3 left-3 w-2.5 h-2.5 border-t border-l border-white/20 pointer-events-none" />
        <span className="absolute top-3 right-3 w-2.5 h-2.5 border-t border-r border-white/20 pointer-events-none" />
        <span className="absolute bottom-3 left-3 w-2.5 h-2.5 border-b border-l border-white/20 pointer-events-none" />
        <span className="absolute bottom-3 right-3 w-2.5 h-2.5 border-b border-r border-white/20 pointer-events-none" />

        {/* Interactive Toolbar */}
        <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-1 p-1 bg-[#11131a] border border-white/[0.08] rounded-xl z-20">
          {(
            [
              { id: "select", icon: MousePointer2, label: "Select", keycap: "V" },
              { id: "rect", icon: RectangleHorizontalIcon, label: "Rectangle", keycap: "R" },
              { id: "diamond", icon: Diamond, label: "Diamond", keycap: "D" },
              { id: "pencil", icon: PencilLine, label: "Sketch", keycap: "P" },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                title={`${item.label} (${item.keycap})`}
                className={`draft-control h-8 px-2.5 flex items-center gap-1.5 text-xs cursor-pointer ${
                  active
                    ? "bg-[#3b76f6] text-white"
                    : "text-[#9ea4b3] hover:text-[#f2efe9] hover:bg-white/[0.06]"
                }`}
              >
                <Icon size={14} strokeWidth={1.5} />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Left Properties Inspector (Interactive) */}
        <div className="hidden md:flex absolute left-4 top-16 w-56 bg-[#11131a] border border-white/[0.08] rounded-xl p-4 text-left z-20 flex-col gap-3">
          <div className="flex justify-between items-center border-b border-white/[0.08] pb-2">
            <span className="text-xs font-medium text-[#f2efe9]">Inspector</span>
            <span className="text-xs font-mono capitalize text-[#7eb0ff]">
              {selectedNode.type}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-[#686f82]">Stroke</span>
            <div className="flex gap-2 items-center">
              {SWATCHES.map((swatch) => {
                const active = selectedNode.stroke === swatch.stroke;
                return (
                  <button
                    key={swatch.label}
                    type="button"
                    aria-label={swatch.label}
                    onClick={() =>
                      updateSelected({ stroke: swatch.stroke, fill: swatch.fill })
                    }
                    className={`w-5 h-5 rounded-full transition-colors cursor-pointer ${
                      active
                        ? "ring-2 ring-[#7eb0ff] ring-offset-2 ring-offset-[#11131a]"
                        : "opacity-80 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: swatch.stroke }}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-[#686f82]">Fill style</span>
            <div className="grid grid-cols-3 gap-1 text-xs">
              {(
                [
                  { label: "Solid", val: "solid" },
                  { label: "Hatch", val: "hachure" },
                  { label: "Cross", val: "cross-hatch" },
                ] as const
              ).map((opt) => {
                const active = selectedNode.fillStyle === opt.val;
                return (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => updateSelected({ fillStyle: opt.val })}
                    className={`py-1 rounded-md border transition-colors cursor-pointer ${
                      active
                        ? "bg-[#3b76f6]/20 border-[#3b76f6] text-[#7eb0ff] font-medium"
                        : "bg-[#181b24] border-white/[0.08] text-[#9ea4b3] hover:text-[#f2efe9]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-[#686f82]">Ink feel</span>
            <div className="grid grid-cols-2 gap-1 text-xs">
              {[
                { label: "Sketchy", val: 1.2 },
                { label: "Clean", val: 0.2 },
              ].map((opt) => {
                const active =
                  opt.val > 0.5 ? selectedNode.roughness > 0.5 : selectedNode.roughness <= 0.5;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => updateSelected({ roughness: opt.val })}
                    className={`py-1 rounded-md border transition-colors cursor-pointer ${
                      active
                        ? "bg-[#3b76f6]/20 border-[#3b76f6] text-[#7eb0ff] font-medium"
                        : "bg-[#181b24] border-white/[0.08] text-[#9ea4b3] hover:text-[#f2efe9]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live Interactive RoughJS Canvas */}
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className={`relative z-10 w-full h-full touch-none ${
            tool === "select" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"
          }`}
          aria-label="Interactive RoughJS architecture studio"
        />

        {/* Static Collaborator Cursor */}
        <div className="hidden sm:flex absolute top-24 right-20 items-center gap-1.5 pointer-events-none z-20">
          <MousePointer2 size={14} className="text-[#4cc38a] fill-[#4cc38a]" />
          <span className="bg-[#11131a] text-[#f2efe9] border border-white/[0.12] font-mono text-xs px-2 py-0.5 rounded-md">
            Maya
          </span>
        </div>

        {/* Bottom Status Bar */}
        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between pointer-events-none z-20">
          <div className="bg-[#11131a] border border-white/[0.08] rounded-lg px-2.5 py-1 text-xs font-mono tabular-nums text-[#9ea4b3]">
            100%
          </div>
          <div className="hidden sm:flex items-center gap-2 bg-[#11131a] border border-white/[0.08] rounded-lg px-3 py-1 text-xs text-[#9ea4b3]">
            <Hand size={12} strokeWidth={1.5} className="text-[#7eb0ff]" />
            <span>Drag nodes, toggle fills, or sketch with the toolbar</span>
          </div>
        </div>
      </div>
    </div>
  );
}
