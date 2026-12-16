import type { Tool } from "@/components/Canvas";
import { getExistingShapes } from "./http";
import rough from "roughjs";
import type { CanvasTheme } from "./themes";

export type ShapeStyle = {
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  opacity: number;
  strokeStyle: "solid" | "dashed" | "dotted";
  roughness: number;
  fillStyle?: "solid" | "hatch" | "cross-hatch";
};

export type Shape =
  | {
      id?: number | string;
      type: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      style?: ShapeStyle;
      seed?: number;
      updatedAt?: number;
    }
  | {
      id?: number | string;
      type: "diamond";
      x: number;
      y: number;
      width: number;
      height: number;
      style?: ShapeStyle;
      seed?: number;
      updatedAt?: number;
    }
  | {
      id?: number | string;
      type: "circle";
      centerX: number;
      centerY: number;
      radius: number;
      style?: ShapeStyle;
      seed?: number;
      updatedAt?: number;
    }
  | {
      id?: number | string;
      type: "pencil";
      points: { x: number; y: number }[];
      style?: ShapeStyle;
      seed?: number;
      updatedAt?: number;
    }
  | {
      id?: number | string;
      type: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      style?: ShapeStyle;
      seed?: number;
      updatedAt?: number;
    }
  | {
      id?: number | string;
      type: "arrow";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      style?: ShapeStyle;
      seed?: number;
      updatedAt?: number;
    }
  | {
      id?: number | string;
      type: "text";
      x: number;
      y: number;
      text: string;
      style?: ShapeStyle;
      seed?: number;
      updatedAt?: number;
    }
  | {
      id?: number | string;
      type: "image";
      x: number;
      y: number;
      width: number;
      height: number;
      src: string;
      style?: ShapeStyle;
      seed?: number;
      updatedAt?: number;
    };

// Palette of visually distinct colors for remote cursors
const CURSOR_COLORS = [
  "#6366f1", // indigo
  "#ec4899", // pink
  "#f59e0b", // amber
  "#10b981", // emerald
  "#3b82f6", // blue
  "#ef4444", // red
  "#8b5cf6", // violet
  "#14b8a6", // teal
  "#f97316", // orange
  "#84cc16", // lime
];

export interface RemoteCursor {
  userId: string;
  name: string;
  x: number; // screen-space X
  y: number; // screen-space Y
  color: string;
  lastSeen: number; // Date.now()
}

type InteractionKind =
  | { kind: "idle" }
  | { kind: "drawing" }
  | { kind: "panning"; cause: "hand" | "space" | "middle" }
  | { kind: "dragging" }
  | { kind: "erasing"; erasedAny: boolean };

type TouchKind = "idle" | "touching" | "pinching";

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private roughCanvas: ReturnType<typeof rough.canvas> | null = null;
  private existingShapes: Shape[];
  private roomId: string;
  private interaction: InteractionKind = { kind: "idle" };
  private startX = 0;
  private startY = 0;
  private selectedTool: Tool = "circle";
  private currentPencilPoints: { x: number; y: number }[] = [];

  // Selection + Drag state
  private selectedShapeIndex: number | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;

  // Active Style state (for new shapes), Selection callback, Zoom callback, and Tool callback
  public onSelectionChange?: (selectedShape: Shape | null) => void;
  public onZoomChange?: (scale: number) => void;
  public onToolChange?: (tool: Tool) => void;
  private canvasBg = "#07080f";
  private defaultStrokeColor = "#f2efe9";
  private minimapBg = "rgba(15, 18, 34, 0.9)";

  private activeStyle: ShapeStyle = {
    strokeColor: "#f2efe9",
    fillColor: "transparent",
    strokeWidth: 2,
    opacity: 1,
    strokeStyle: "solid",
    roughness: 1,
  };

  // Infinite canvas state
  private panX = 0;
  private panY = 0;
  private scale = 1;
  private spacePressed = false;
  private lastPanX = 0;
  private lastPanY = 0;

  // Undo / Redo history
  private history: Shape[][] = [];
  private historyPointer = -1;

  // Minimap state
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private isDraggingMinimap = false;
  private lastMinimapDraw = 0;

  // Touch tracking state
  private lastTouchX = 0;
  private lastTouchY = 0;
  private touchKind: TouchKind = "idle";
  private initialTouchDistance = 0;
  private initialScale = 1;
  private lastTouchCenter: { x: number; y: number } | null = null;

  // Live cursor presence
  private remoteCursors: Map<string, RemoteCursor> = new Map();
  private cursorColorMap: Map<string, string> = new Map();
  private cursorColorIndex = 0;
  private lastCursorBroadcast = 0;
  private readonly CURSOR_THROTTLE_MS = 16; // 60 fps broadcast
  private readonly CURSOR_EXPIRY_MS = 5000; // remove after 5s of inactivity
  private userId: string;
  private userName: string;

  // High performance Dual-Layer rAF render loop + RoughJS drawable caching
  private isRenderRequested = false;
  private isOverlayRenderRequested = false;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private overlayCtx: CanvasRenderingContext2D | null = null;
  private animationFrameId: number | null = null;
  private isDestroyed = false;
  private roughGenerator: any = null;
  private roughDrawableCache = new Map<string, any>();

  private setCachedDrawable(key: string, drawable: any) {
    if (this.roughDrawableCache.size >= 500) {
      const firstKey = this.roughDrawableCache.keys().next().value;
      if (firstKey) this.roughDrawableCache.delete(firstKey);
    }
    this.roughDrawableCache.set(key, drawable);
  }

  // In-progress shape preview (drawn live during mouse drag)
  private previewShape: Shape | null = null;
  private previewPencilPoints: { x: number; y: number }[] = [];

  socket: WebSocket | null;
  public initPromise: Promise<void>;

  constructor(
    canvas: HTMLCanvasElement,
    roomId: string,
    socket: WebSocket | null,
    userId = "",
    userName = "User",
    initialShapes?: Shape[] | Promise<Shape[]>,
    overlayCanvas?: HTMLCanvasElement | null,
  ) {
    this.canvas = canvas;
    this.ctx = (canvas.getContext("2d", { alpha: false, desynchronized: true }) || canvas.getContext("2d"))!;
    if (overlayCanvas) {
      this.overlayCanvas = overlayCanvas;
      this.overlayCtx = overlayCanvas.getContext("2d");
    }
    this.roughCanvas = rough.canvas(canvas);
    this.roughGenerator = rough.generator();
    this.existingShapes = [];
    this.roomId = roomId;
    this.socket = socket;
    this.userId = userId;
    this.userName = userName;
    this.updateCanvasRect();

    if (Array.isArray(initialShapes)) {
      this.existingShapes = [...initialShapes];
      this.pushHistory();
      this.initPromise = Promise.resolve();
    } else if (initialShapes && typeof (initialShapes as Promise<Shape[]>).then === "function") {
      this.initPromise = (async () => {
        try {
          const shapes = await initialShapes;
          if (Array.isArray(shapes) && shapes.length > 0) {
            this.existingShapes = shapes;
            this.pushHistory();
            this.clearCanvas();
          } else {
            await this.init();
          }
        } catch (_e) {
          await this.init();
        }
      })();
    } else {
      this.initPromise = this.init();
    }

    this.initHandlers();
    this.initMouseHandlers();
    this.startRenderLoop();
    this.requestRender();
  }

  public requestRender() {
    this.isRenderRequested = true;
  }

  public requestOverlayRender() {
    this.isOverlayRenderRequested = true;
  }

  private startRenderLoop() {
    const loop = () => {
      if (this.isDestroyed) return;
      if (this.isRenderRequested) {
        this.isRenderRequested = false;
        this.renderCanvas();
      }
      if (this.overlayCanvas && (this.isOverlayRenderRequested || this.previewShape || this.previewPencilPoints.length > 0 || this.remoteCursors.size > 0)) {
        this.isOverlayRenderRequested = false;
        this.renderOverlay();
      }
      this.animationFrameId = requestAnimationFrame(loop);
    };
    this.animationFrameId = requestAnimationFrame(loop);
  }

  destroy() {
    this.isDestroyed = true;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }
    this.roughDrawableCache.clear();
    this.canvas.removeEventListener("mousedown", this.mouseDownHandler);
    this.canvas.removeEventListener("mouseup", this.mouseUpHandler);
    this.canvas.removeEventListener("mousemove", this.mouseMoveHandler);
    window.removeEventListener("mouseup", this.mouseUpHandler);
    this.canvas.removeEventListener("wheel", this.wheelHandler);
    this.canvas.removeEventListener("touchstart", this.touchStartHandler);
    this.canvas.removeEventListener("touchmove", this.touchMoveHandler);
    this.canvas.removeEventListener("touchend", this.touchEndHandler);
    this.canvas.removeEventListener("touchcancel", this.touchEndHandler);
    window.removeEventListener("keydown", this.keyDownHandler);
    window.removeEventListener("keyup", this.keyUpHandler);
    if (this.socket) {
      this.socket.removeEventListener("message", this.messageListener);
    }
    if (this.minimapCanvas) {
      this.minimapCanvas.removeEventListener("mousedown", this.minimapMouseDownHandler);
      this.minimapCanvas.removeEventListener("mousemove", this.minimapMouseMoveHandler);
    }
    window.removeEventListener("mouseup", this.minimapMouseUpHandler);
    this.remoteCursors.clear();
  }

  private triggerSelectionCallback() {
    if (this.onSelectionChange) {
      if (this.selectedShapeIndex !== null) {
        this.onSelectionChange(this.existingShapes[this.selectedShapeIndex]!);
      } else {
        this.onSelectionChange(null);
      }
    }
  }

  public getActiveStyle(): ShapeStyle {
    return this.activeStyle;
  }

  public setTheme(theme: CanvasTheme) {
    const prevDefault = this.defaultStrokeColor;
    this.canvasBg = theme.canvasBg;
    this.defaultStrokeColor = theme.defaultStroke;
    this.minimapBg = theme.minimapBg;
    if (
      this.activeStyle.strokeColor === prevDefault ||
      this.activeStyle.strokeColor === "#ffffff"
    ) {
      this.activeStyle = { ...this.activeStyle, strokeColor: theme.defaultStroke };
    }
    this.requestRender();
    this.requestOverlayRender();
    this.drawMinimap(true);
  }

  public updateActiveStyle(properties: Partial<ShapeStyle>) {
    this.activeStyle = { ...this.activeStyle, ...properties };
  }

  public updateSelectedShapeStyle(properties: Partial<ShapeStyle>) {
    if (this.selectedShapeIndex !== null) {
      const shape = this.existingShapes[this.selectedShapeIndex]!;
      if (!shape.style) {
        shape.style = {
          strokeColor: this.defaultStrokeColor,
          fillColor: "transparent",
          strokeWidth: 2,
          opacity: 1,
          strokeStyle: "solid",
          roughness: 1,
        };
      }
      shape.style = { ...shape.style, ...properties };

      const now = Date.now();
      shape.updatedAt = now;

      // Also update activeStyle so next drawn shape matches
      this.activeStyle = { ...this.activeStyle, ...properties };

      this.pushHistory();
      this.clearCanvas();
      this.triggerSelectionCallback();

      // Broadcast this update to other clients!
      this.safeSend(
        JSON.stringify({
          type: "move_shape",
          shapeIndex: this.selectedShapeIndex,
          shape,
          shapes: this.existingShapes,
          timestamp: now,
          roomId: this.roomId,
        }),
      );
    }
  }

  setTool(tool: Tool) {
    this.selectedTool = tool;
    // Deselect when switching away from select tool
    if (tool !== "select") {
      this.selectedShapeIndex = null;
      this.triggerSelectionCallback();
      this.clearCanvas();
    }
    // Visual cursor feedback per tool
    if (tool === "hand") {
      this.canvas.style.cursor = "grab";
    } else if (tool === "text") {
      this.canvas.style.cursor = "text";
    } else if (tool === "select") {
      this.canvas.style.cursor = "default";
    } else if (tool === "eraser") {
      this.canvas.style.cursor = "cell";
    } else {
      this.canvas.style.cursor = "crosshair";
    }
    if (this.onToolChange) {
      this.onToolChange(tool);
    }
  }

  async init() {
    this.existingShapes = await getExistingShapes(this.roomId);
    this.pushHistory();
    this.clearCanvas();
  }

  /** Save a snapshot of existingShapes to the history stack */
  private pushHistory() {
    // Discard any future states beyond the current pointer
    this.history = this.history.slice(0, this.historyPointer + 1);
    this.history.push(
      this.existingShapes.map((s) => {
        if (s.type === "pencil") {
          return {
            type: "pencil" as const,
            points: s.points.map((p) => ({ ...p })),
            style: s.style ? { ...s.style } : undefined,
            seed: s.seed,
          };
        }
        return {
          ...s,
          style: s.style ? { ...s.style } : undefined,
        };
      }),
    );
    // Cap history at 100 entries to prevent memory from growing unbounded
    const MAX_HISTORY = 100;
    if (this.history.length > MAX_HISTORY) {
      this.history = this.history.slice(this.history.length - MAX_HISTORY);
    }
    this.historyPointer = this.history.length - 1;
  }

  undo() {
    if (this.historyPointer > 0) {
      this.historyPointer--;
      this.existingShapes = [...this.history[this.historyPointer]!];
      this.selectedShapeIndex = null;
      this.triggerSelectionCallback();
      this.clearCanvas();
    }
  }

  redo() {
    if (this.historyPointer < this.history.length - 1) {
      this.historyPointer++;
      this.existingShapes = [...this.history[this.historyPointer]!];
      this.selectedShapeIndex = null;
      this.triggerSelectionCallback();
      this.clearCanvas();
    }
  }

  bringToFront() {
    if (this.selectedShapeIndex === null || this.selectedShapeIndex >= this.existingShapes.length - 1) return;
    const [shape] = this.existingShapes.splice(this.selectedShapeIndex, 1);
    if (shape) {
      this.existingShapes.push(shape);
      this.selectedShapeIndex = this.existingShapes.length - 1;
      this.triggerSelectionCallback();
      this.pushHistory();
      this.clearCanvas();
      this.syncShapesToSocket();
    }
  }

  sendToBack() {
    if (this.selectedShapeIndex === null || this.selectedShapeIndex <= 0) return;
    const [shape] = this.existingShapes.splice(this.selectedShapeIndex, 1);
    if (shape) {
      this.existingShapes.unshift(shape);
      this.selectedShapeIndex = 0;
      this.triggerSelectionCallback();
      this.pushHistory();
      this.clearCanvas();
      this.syncShapesToSocket();
    }
  }

  bringForward() {
    if (this.selectedShapeIndex === null || this.selectedShapeIndex >= this.existingShapes.length - 1) return;
    const idx = this.selectedShapeIndex;
    const temp = this.existingShapes[idx]!;
    this.existingShapes[idx] = this.existingShapes[idx + 1]!;
    this.existingShapes[idx + 1] = temp;
    this.selectedShapeIndex = idx + 1;
    this.triggerSelectionCallback();
    this.pushHistory();
    this.clearCanvas();
    this.syncShapesToSocket();
  }

  sendBackward() {
    if (this.selectedShapeIndex === null || this.selectedShapeIndex <= 0) return;
    const idx = this.selectedShapeIndex;
    const temp = this.existingShapes[idx]!;
    this.existingShapes[idx] = this.existingShapes[idx - 1]!;
    this.existingShapes[idx - 1] = temp;
    this.selectedShapeIndex = idx - 1;
    this.triggerSelectionCallback();
    this.pushHistory();
    this.clearCanvas();
    this.syncShapesToSocket();
  }

  private syncShapesToSocket() {
    this.safeSend(
      JSON.stringify({
        type: "sync_shapes",
        shapes: this.existingShapes,
        roomId: this.roomId,
      })
    );
  }

  /** Assign a stable color to a remote user's cursor */
  private getCursorColor(userId: string): string {
    if (!this.cursorColorMap.has(userId)) {
      const color = CURSOR_COLORS[this.cursorColorIndex % CURSOR_COLORS.length]!;
      this.cursorColorMap.set(userId, color);
      this.cursorColorIndex++;
    }
    return this.cursorColorMap.get(userId)!;
  }

  private messageListener = (event: MessageEvent<any>) => {
    if (typeof event.data !== "string") {
      return;
    }

    try {
      const message = JSON.parse(event.data);
      if (message.type === "cursor") {
        // Handle remote cursor presence update
        const uid = message.userId as string;
        if (!uid) return;
        const color = this.getCursorColor(uid);
        this.remoteCursors.set(uid, {
          userId: uid,
          name: (message.name as string) || "User",
          x: message.x as number,
          y: message.y as number,
          color,
          lastSeen: Date.now(),
        });
        // Prune stale cursors
        const now = Date.now();
        this.remoteCursors.forEach((cursor, key) => {
          if (now - cursor.lastSeen > this.CURSOR_EXPIRY_MS) {
            this.remoteCursors.delete(key);
          }
        });
        // Fast 60fps overlay update without redrawing static shapes
        if (this.overlayCanvas) {
          this.requestOverlayRender();
        } else {
          this.clearCanvas();
        }
        return;
      }
      if (message.type === "chat") {
        let parsedPayload: any = message.message;
        if (typeof message.message === "string") {
          try {
            parsedPayload = JSON.parse(message.message);
          } catch (_e) {
            parsedPayload = null;
          }
        }
        const incomingShape = parsedPayload?.shape || parsedPayload;
        if (incomingShape && incomingShape.type) {
          let existingIdx = -1;
          if (incomingShape.seed !== undefined && incomingShape.seed !== null) {
            existingIdx = this.existingShapes.findIndex((s) => s.seed === incomingShape.seed);
          } else if (incomingShape.id !== undefined && incomingShape.id !== null) {
            existingIdx = this.existingShapes.findIndex((s) => s.id === incomingShape.id);
          }

          if (existingIdx !== -1) {
            this.existingShapes[existingIdx] = incomingShape;
          } else {
            this.existingShapes.push(incomingShape);
          }
          this.pushHistory();
          this.clearCanvas();
        }
      } else if (message.type === "undo") {
        this.undo();
      } else if (message.type === "redo") {
        this.redo();
      } else if (message.type === "delete_shape") {
        let targetIndex = -1;
        if (message.shapeId !== undefined && message.shapeId !== null) {
          targetIndex = this.existingShapes.findIndex((s) => s.id === message.shapeId);
        }
        if (targetIndex === -1 && message.shapeSeed !== undefined && message.shapeSeed !== null) {
          targetIndex = this.existingShapes.findIndex((s) => s.seed === message.shapeSeed);
        }
        if (
          targetIndex === -1 &&
          typeof message.shapeIndex === "number" &&
          message.shapeIndex >= 0 &&
          message.shapeIndex < this.existingShapes.length
        ) {
          targetIndex = message.shapeIndex;
        }

        if (targetIndex !== -1) {
          this.existingShapes.splice(targetIndex, 1);
          if (this.selectedShapeIndex === targetIndex) {
            this.selectedShapeIndex = null;
            this.triggerSelectionCallback();
          } else if (this.selectedShapeIndex !== null && this.selectedShapeIndex > targetIndex) {
            this.selectedShapeIndex--;
          }
          this.pushHistory();
          this.clearCanvas();
        }
      } else if (message.type === "move_shape") {
        const index = message.shapeIndex as number;
        const movedShape = message.shape;
        if (movedShape) {
          let targetIndex = -1;
          if (movedShape.seed !== undefined && movedShape.seed !== null) {
            targetIndex = this.existingShapes.findIndex((s) => s.seed === movedShape.seed);
          } else if (movedShape.id !== undefined && movedShape.id !== null) {
            targetIndex = this.existingShapes.findIndex((s) => s.id === movedShape.id);
          }
          if (targetIndex === -1 && typeof index === "number" && index >= 0 && index < this.existingShapes.length) {
            targetIndex = index;
          }

          if (targetIndex >= 0 && targetIndex < this.existingShapes.length) {
            const existing = this.existingShapes[targetIndex]!;
            const incomingTs = movedShape.updatedAt ?? message.timestamp ?? Date.now();
            const localTs = existing.updatedAt ?? 0;

            if (incomingTs >= localTs) {
              this.existingShapes[targetIndex] = movedShape;
              if (this.selectedShapeIndex === targetIndex) {
                this.triggerSelectionCallback();
              }
              this.pushHistory();
              this.clearCanvas();
            }
          } else {
            this.existingShapes.push(movedShape);
            this.pushHistory();
            this.clearCanvas();
          }
        }
      } else if (message.type === "sync_shapes") {
        if (Array.isArray(message.shapes)) {
          this.existingShapes = message.shapes;
          this.selectedShapeIndex = null;
          this.triggerSelectionCallback();
          this.pushHistory();
          this.clearCanvas();
        }
      }
    } catch (e) {
      console.error("Error parsing WS message:", e);
    }
  };

  initHandlers() {
    if (this.socket) {
      this.socket.addEventListener("message", this.messageListener);
    }
  }

  private safeSend(data: string) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(data);
    }
  }

  public updateSocket(newSocket: WebSocket | null) {
    if (this.socket === newSocket) return;
    if (this.socket) {
      try {
        this.socket.removeEventListener("message", this.messageListener);
      } catch (_e) {}
    }
    this.socket = newSocket;
    if (this.socket) {
      this.socket.addEventListener("message", this.messageListener);
    }
  }

  /** Convert screen (pixel) coordinates to world coordinates */
  private screenToWorld(screenX: number, screenY: number) {
    return {
      x: screenX / this.scale + this.panX,
      y: screenY / this.scale + this.panY,
    };
  }

  /** Get bounding box for any shape (in world coordinates) */
  private getShapeBounds(shape: Shape): {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } {
    if (shape.type === "rect" || shape.type === "diamond" || shape.type === "image") {
      const minX = Math.min(shape.x, shape.x + shape.width);
      const maxX = Math.max(shape.x, shape.x + shape.width);
      const minY = Math.min(shape.y, shape.y + shape.height);
      const maxY = Math.max(shape.y, shape.y + shape.height);
      return { minX, minY, maxX, maxY };
    } else if (shape.type === "circle") {
      const r = Math.abs(shape.radius);
      return {
        minX: shape.centerX - r,
        minY: shape.centerY - r,
        maxX: shape.centerX + r,
        maxY: shape.centerY + r,
      };
    } else if (shape.type === "line" || shape.type === "arrow") {
      return {
        minX: Math.min(shape.x1, shape.x2),
        minY: Math.min(shape.y1, shape.y2),
        maxX: Math.max(shape.x1, shape.x2),
        maxY: Math.max(shape.y1, shape.y2),
      };
    } else if (shape.type === "text") {
      this.ctx.save();
      this.ctx.font = "20px 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      const metrics = this.ctx.measureText(shape.text);
      const textWidth = metrics.width;
      const textHeight = 20;
      this.ctx.restore();
      return {
        minX: shape.x,
        minY: shape.y - textHeight,
        maxX: shape.x + textWidth,
        maxY: shape.y + 4,
      };
    } else {
      // pencil — bounding box of all points
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (const p of shape.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      return { minX, minY, maxX, maxY };
    }
  }

  /** Hit-test a world-space point against a shape */
  private hitTestShape(shape: Shape, wx: number, wy: number): boolean {
    if (shape.type === "rect" || shape.type === "image") {
      const bounds = this.getShapeBounds(shape);
      return (
        wx >= bounds.minX &&
        wx <= bounds.maxX &&
        wy >= bounds.minY &&
        wy <= bounds.maxY
      );
    } else if (shape.type === "diamond") {
      const bounds = this.getShapeBounds(shape);
      if (wx < bounds.minX || wx > bounds.maxX || wy < bounds.minY || wy > bounds.maxY) return false;
      const cx = bounds.minX + (bounds.maxX - bounds.minX) / 2;
      const cy = bounds.minY + (bounds.maxY - bounds.minY) / 2;
      const halfW = (bounds.maxX - bounds.minX) / 2;
      const halfH = (bounds.maxY - bounds.minY) / 2;
      if (halfW === 0 || halfH === 0) return false;
      return Math.abs(wx - cx) / halfW + Math.abs(wy - cy) / halfH <= 1.05;
    } else if (shape.type === "circle") {
      const dx = wx - shape.centerX;
      const dy = wy - shape.centerY;
      return dx * dx + dy * dy <= shape.radius * shape.radius;
    } else if (shape.type === "line" || shape.type === "arrow") {
      const tolerance = 6 / this.scale;
      return (
        this.pointToSegmentDist(
          wx,
          wy,
          shape.x1,
          shape.y1,
          shape.x2,
          shape.y2,
        ) <= tolerance
      );
    } else if (shape.type === "text") {
      const bounds = this.getShapeBounds(shape);
      return (
        wx >= bounds.minX &&
        wx <= bounds.maxX &&
        wy >= bounds.minY &&
        wy <= bounds.maxY
      );
    } else {
      // pencil — check proximity to any segment (within 6 world-px tolerance)
      const tolerance = 6 / this.scale;
      for (let i = 0; i < shape.points.length - 1; i++) {
        const a = shape.points[i]!;
        const b = shape.points[i + 1]!;
        if (this.pointToSegmentDist(wx, wy, a.x, a.y, b.x, b.y) <= tolerance) {
          return true;
        }
      }
      return false;
    }
  }

  /** Distance from point (px, py) to line segment (ax, ay)-(bx, by) */
  private pointToSegmentDist(
    px: number,
    py: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): number {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - ax, py - ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  /** Find the top-most shape under a world-space point (last drawn = on top) */
  private findShapeAt(wx: number, wy: number): number | null {
    for (let i = this.existingShapes.length - 1; i >= 0; i--) {
      if (this.hitTestShape(this.existingShapes[i]!, wx, wy)) {
        return i;
      }
    }
    return null;
  }

  /** Translate a shape by (dx, dy) in world coordinates */
  private moveShape(shape: Shape, dx: number, dy: number) {
    if (shape.type === "rect" || shape.type === "diamond" || shape.type === "image") {
      shape.x += dx;
      shape.y += dy;
    } else if (shape.type === "circle") {
      shape.centerX += dx;
      shape.centerY += dy;
    } else if (shape.type === "pencil") {
      for (const p of shape.points) {
        p.x += dx;
        p.y += dy;
      }
    } else if (shape.type === "line" || shape.type === "arrow") {
      shape.x1 += dx;
      shape.y1 += dy;
      shape.x2 += dx;
      shape.y2 += dy;
    } else if (shape.type === "text") {
      shape.x += dx;
      shape.y += dy;
    }
  }

  /** Draw a pencil shape using quadratic curves for smoothness */
  private drawPencilShape(points: { x: number; y: number }[], targetCtx: CanvasRenderingContext2D = this.ctx) {
    if (points.length < 2) return;

    targetCtx.save();
    targetCtx.lineCap = "round";
    targetCtx.lineJoin = "round";
    targetCtx.beginPath();
    targetCtx.moveTo(points[0]!.x, points[0]!.y);

    if (points.length === 2) {
      targetCtx.lineTo(points[1]!.x, points[1]!.y);
    } else {
      // Use quadratic curves through midpoints for smoothness
      for (let i = 1; i < points.length - 1; i++) {
        const midX = (points[i]!.x + points[i + 1]!.x) / 2;
        const midY = (points[i]!.y + points[i + 1]!.y) / 2;
        targetCtx.quadraticCurveTo(points[i]!.x, points[i]!.y, midX, midY);
      }
      // Draw the last segment
      const last = points[points.length - 1]!;
      const secondLast = points[points.length - 2]!;
      targetCtx.quadraticCurveTo(secondLast.x, secondLast.y, last.x, last.y);
    }

    targetCtx.stroke();
    targetCtx.restore();
  }

  /** Draw an arrowhead at (tipX, tipY) pointing from (fromX, fromY) */
  private drawArrowhead(
    fromX: number,
    fromY: number,
    tipX: number,
    tipY: number,
    targetCtx: CanvasRenderingContext2D = this.ctx,
  ) {
    const headLength = 12 / this.scale;
    const angle = Math.atan2(tipY - fromY, tipX - fromX);
    targetCtx.beginPath();
    targetCtx.moveTo(tipX, tipY);
    targetCtx.lineTo(
      tipX - headLength * Math.cos(angle - Math.PI / 6),
      tipY - headLength * Math.sin(angle - Math.PI / 6),
    );
    targetCtx.moveTo(tipX, tipY);
    targetCtx.lineTo(
      tipX - headLength * Math.cos(angle + Math.PI / 6),
      tipY - headLength * Math.sin(angle + Math.PI / 6),
    );
    targetCtx.stroke();
  }

  /** Draw all remote cursors in screen space */
  private drawRemoteCursors(targetCtx: CanvasRenderingContext2D = this.ctx) {
    const ctx = targetCtx;
    // Reset to screen space
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const now = Date.now();
    this.remoteCursors.forEach((cursor) => {
      if (now - cursor.lastSeen > this.CURSOR_EXPIRY_MS) return;

      const { x, y, name, color } = cursor;

      // Fade out in the last second of expiry
      const age = now - cursor.lastSeen;
      const fadeStart = this.CURSOR_EXPIRY_MS - 1000;
      const alpha = age > fadeStart
        ? 1 - (age - fadeStart) / 1000
        : 1;

      ctx.globalAlpha = Math.max(0, alpha);

      // --- Cursor arrow ---
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      // Simple arrow cursor shape
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 20);
      ctx.lineTo(4.5, 15.5);
      ctx.lineTo(9, 24);
      ctx.lineTo(11, 23);
      ctx.lineTo(6.5, 14.5);
      ctx.lineTo(12, 14.5);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // --- Name label ---
      const labelX = x + 14;
      const labelY = y + 6;
      const labelText = name.length > 16 ? name.slice(0, 14) + "…" : name;
      ctx.font = "bold 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      const textWidth = ctx.measureText(labelText).width;
      const paddingH = 7;
      const boxW = textWidth + paddingH * 2;
      const boxH = 20;

      // Rounded rect background
      ctx.save();
      ctx.fillStyle = color;
      const rx = 4;
      ctx.beginPath();
      ctx.moveTo(labelX + rx, labelY);
      ctx.lineTo(labelX + boxW - rx, labelY);
      ctx.arcTo(labelX + boxW, labelY, labelX + boxW, labelY + rx, rx);
      ctx.lineTo(labelX + boxW, labelY + boxH - rx);
      ctx.arcTo(labelX + boxW, labelY + boxH, labelX + boxW - rx, labelY + boxH, rx);
      ctx.lineTo(labelX + rx, labelY + boxH);
      ctx.arcTo(labelX, labelY + boxH, labelX, labelY + boxH - rx, rx);
      ctx.lineTo(labelX, labelY + rx);
      ctx.arcTo(labelX, labelY, labelX + rx, labelY, rx);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Label text
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText(labelText, labelX + paddingH, labelY + boxH / 2);
      ctx.restore();

      ctx.globalAlpha = 1;
    });

    ctx.restore();
  }

  clearCanvas() {
    this.requestRender();
  }

  renderCanvas() {
    // Reset transform to identity so fillRect covers the whole physical canvas
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.fillStyle = this.canvasBg;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Global smoothing & rendering quality
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = "high";
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";

    // Initialize or reuse the RoughJS canvas & generator instances
    const rc = this.roughCanvas ?? (this.roughCanvas = rough.canvas(this.canvas));
    const generator = this.roughGenerator || (this.roughGenerator = rough.generator());

    // Apply pan + zoom transform for all shape drawing
    this.ctx.save();
    this.ctx.setTransform(
      this.scale,
      0,
      0,
      this.scale,
      -this.panX * this.scale,
      -this.panY * this.scale,
    );

    // Viewport bounds in world coordinates (with margin)
    const vpLeft = this.panX - 50;
    const vpTop = this.panY - 50;
    const vpRight = this.panX + this.canvas.width / this.scale + 50;
    const vpBottom = this.panY + this.canvas.height / this.scale + 50;

    this.existingShapes.forEach((shape, index) => {
      const bounds = this.getShapeBounds(shape);
      if (
        bounds.maxX < vpLeft ||
        bounds.minX > vpRight ||
        bounds.maxY < vpTop ||
        bounds.minY > vpBottom
      ) {
        return;
      }

      // Default styles if shape has no style properties
      const style = shape.style || {
        strokeColor: this.defaultStrokeColor,
        fillColor: "transparent",
        strokeWidth: 2,
        opacity: 1,
        strokeStyle: "solid",
        roughness: 0,
      };

      this.ctx.save();
      this.ctx.globalAlpha = style.opacity;

      // Apply line dash style
      if (style.strokeStyle === "dashed") {
        this.ctx.setLineDash([10 / this.scale, 5 / this.scale]);
      } else if (style.strokeStyle === "dotted") {
        this.ctx.setLineDash([2 / this.scale, 4 / this.scale]);
      } else {
        this.ctx.setLineDash([]);
      }

      // Always draw the shape with its actual stroke color.
      // Selection is shown via the dashed bounding box drawn below.
      const isSelected = index === this.selectedShapeIndex;
      this.ctx.strokeStyle = style.strokeColor;
      this.ctx.lineWidth = style.strokeWidth / this.scale;

      this.ctx.fillStyle = style.fillColor;

      // Build RoughJS options
      const strokeLineDash =
        style.strokeStyle === "dashed"
          ? [10, 5]
          : style.strokeStyle === "dotted"
            ? [2, 4]
            : undefined;

      const seedValue = shape.seed || Math.floor(Math.abs(
        (shape.type === "rect" ? shape.x * 31 + shape.y : 
         shape.type === "circle" ? shape.centerX * 31 + shape.centerY :
         shape.type === "line" || shape.type === "arrow" ? shape.x1 * 31 + shape.y1 :
         shape.type === "pencil" && shape.points.length > 0 ? shape.points[0]!.x * 31 + shape.points[0]!.y : 
         12345) % 2000000000
      )) || 1;

      const roughOptions = {
        seed: seedValue,
        roughness:
          style.roughness === 1 ? 1.5 : style.roughness === 2 ? 2.8 : 0,
        stroke: style.strokeColor,
        strokeWidth: style.strokeWidth,
        fill: style.fillColor === "transparent" ? undefined : style.fillColor,
        fillStyle: style.fillStyle || "solid",
        strokeLineDash,
      };

      if (shape.type === "rect") {
        if (style.roughness > 0) {
          const cacheKey = `rect_${seedValue}_${style.strokeColor}_${roughOptions.fill}_${roughOptions.strokeWidth}_${roughOptions.roughness}_${style.strokeStyle}_${style.fillStyle}_${shape.width}_${shape.height}`;
          let drawable = this.roughDrawableCache.get(cacheKey);
          if (!drawable) {
            drawable = generator.rectangle(0, 0, shape.width, shape.height, roughOptions);
            this.setCachedDrawable(cacheKey, drawable);
          }
          this.ctx.save();
          this.ctx.translate(shape.x, shape.y);
          rc.draw(drawable);
          this.ctx.restore();
        } else {
          if (style.fillColor !== "transparent") {
            this.ctx.fillRect(shape.x, shape.y, shape.width, shape.height);
          }
          this.ctx.strokeRect(shape.x, shape.y, shape.width, shape.height);
        }
      } else if (shape.type === "diamond") {
        const w = shape.width;
        const h = shape.height;
        const cx = w / 2;
        const cy = h / 2;
        if (style.roughness > 0) {
          const cacheKey = `diamond_${seedValue}_${style.strokeColor}_${roughOptions.fill}_${roughOptions.strokeWidth}_${roughOptions.roughness}_${style.strokeStyle}_${style.fillStyle}_${w}_${h}`;
          let drawable = this.roughDrawableCache.get(cacheKey);
          if (!drawable) {
            const pts: [number, number][] = [
              [cx, 0],
              [w, cy],
              [cx, h],
              [0, cy],
            ];
            drawable = generator.polygon(pts, roughOptions);
            this.setCachedDrawable(cacheKey, drawable);
          }
          this.ctx.save();
          this.ctx.translate(shape.x, shape.y);
          rc.draw(drawable);
          this.ctx.restore();
        } else {
          const wx = shape.x;
          const wy = shape.y;
          this.ctx.beginPath();
          this.ctx.moveTo(wx + cx, wy);
          this.ctx.lineTo(wx + w, wy + cy);
          this.ctx.lineTo(wx + cx, wy + h);
          this.ctx.lineTo(wx, wy + cy);
          this.ctx.closePath();
          if (style.fillColor !== "transparent") {
            this.ctx.fill();
          }
          this.ctx.stroke();
        }
      } else if (shape.type === "circle") {
        const diameter = Math.abs(shape.radius) * 2;
        if (style.roughness > 0) {
          const cacheKey = `circle_${seedValue}_${style.strokeColor}_${roughOptions.fill}_${roughOptions.strokeWidth}_${roughOptions.roughness}_${style.strokeStyle}_${style.fillStyle}_${diameter}`;
          let drawable = this.roughDrawableCache.get(cacheKey);
          if (!drawable) {
            drawable = generator.circle(0, 0, diameter, roughOptions);
            this.setCachedDrawable(cacheKey, drawable);
          }
          this.ctx.save();
          this.ctx.translate(shape.centerX, shape.centerY);
          rc.draw(drawable);
          this.ctx.restore();
        } else {
          if (style.fillColor !== "transparent") {
            this.ctx.beginPath();
            this.ctx.arc(
              shape.centerX,
              shape.centerY,
              Math.abs(shape.radius),
              0,
              Math.PI * 2,
            );
            this.ctx.fill();
            this.ctx.closePath();
          }
          this.ctx.beginPath();
          this.ctx.arc(
            shape.centerX,
            shape.centerY,
            Math.abs(shape.radius),
            0,
            Math.PI * 2,
          );
          this.ctx.stroke();
          this.ctx.closePath();
        }
      } else if (shape.type === "pencil") {
        if (style.roughness > 0 && shape.points.length >= 2) {
          const pts = shape.points.map((p) => [p.x, p.y] as [number, number]);
          const cacheKey = `pencil_${seedValue}_${style.strokeColor}_${roughOptions.strokeWidth}_${roughOptions.roughness}_${shape.points.length}_${shape.points[0]?.x}_${shape.points[0]?.y}`;
          let drawable = this.roughDrawableCache.get(cacheKey);
          if (!drawable) {
            drawable = generator.curve(pts, roughOptions);
            this.setCachedDrawable(cacheKey, drawable);
          }
          rc.draw(drawable);
        } else {
          this.drawPencilShape(shape.points);
        }
      } else if (shape.type === "line") {
        const dx = shape.x2 - shape.x1;
        const dy = shape.y2 - shape.y1;
        if (style.roughness > 0) {
          const cacheKey = `line_${seedValue}_${style.strokeColor}_${roughOptions.strokeWidth}_${roughOptions.roughness}_${dx}_${dy}`;
          let drawable = this.roughDrawableCache.get(cacheKey);
          if (!drawable) {
            drawable = generator.line(0, 0, dx, dy, roughOptions);
            this.setCachedDrawable(cacheKey, drawable);
          }
          this.ctx.save();
          this.ctx.translate(shape.x1, shape.y1);
          rc.draw(drawable);
          this.ctx.restore();
        } else {
          this.ctx.beginPath();
          this.ctx.moveTo(shape.x1, shape.y1);
          this.ctx.lineTo(shape.x2, shape.y2);
          this.ctx.stroke();
        }
      } else if (shape.type === "arrow") {
        const dx = shape.x2 - shape.x1;
        const dy = shape.y2 - shape.y1;
        if (style.roughness > 0) {
          const cacheKey = `arrow_${seedValue}_${style.strokeColor}_${roughOptions.strokeWidth}_${roughOptions.roughness}_${dx}_${dy}`;
          let drawable = this.roughDrawableCache.get(cacheKey);
          if (!drawable) {
            const headLength = 12 / this.scale;
            const angle = Math.atan2(dy, dx);
            const wing1X = dx - headLength * Math.cos(angle - Math.PI / 6);
            const wing1Y = dy - headLength * Math.sin(angle - Math.PI / 6);
            const wing2X = dx - headLength * Math.cos(angle + Math.PI / 6);
            const wing2Y = dy - headLength * Math.sin(angle + Math.PI / 6);
            const l1 = generator.line(0, 0, dx, dy, roughOptions);
            const l2 = generator.line(dx, dy, wing1X, wing1Y, roughOptions);
            const l3 = generator.line(dx, dy, wing2X, wing2Y, roughOptions);
            drawable = [l1, l2, l3];
            this.setCachedDrawable(cacheKey, drawable);
          }
          this.ctx.save();
          this.ctx.translate(shape.x1, shape.y1);
          if (Array.isArray(drawable)) {
            drawable.forEach((d) => rc.draw(d));
          } else {
            rc.draw(drawable);
          }
          this.ctx.restore();
        } else {
          this.ctx.beginPath();
          this.ctx.moveTo(shape.x1, shape.y1);
          this.ctx.lineTo(shape.x2, shape.y2);
          this.ctx.stroke();
          this.drawArrowhead(shape.x1, shape.y1, shape.x2, shape.y2);
        }
      } else if (shape.type === "text") {
        this.ctx.fillStyle = style.strokeColor;
        this.ctx.font = "20px sans-serif";
        this.ctx.textBaseline = "alphabetic";
        this.ctx.fillText(shape.text, shape.x, shape.y);
      }

      this.ctx.restore();

      // Draw selection bounding box
      if (isSelected) {
        const bounds = this.getShapeBounds(shape);
        const padding = 4 / this.scale;
        this.ctx.save();
        this.ctx.setLineDash([6 / this.scale, 4 / this.scale]);
        this.ctx.strokeStyle = "rgba(59, 130, 246, 0.6)";
        this.ctx.lineWidth = 1 / this.scale;
        this.ctx.strokeRect(
          bounds.minX - padding,
          bounds.minY - padding,
          bounds.maxX - bounds.minX + padding * 2,
          bounds.maxY - bounds.minY + padding * 2,
        );
        this.ctx.restore();
      }
    });

    // Reset lineWidth
    this.ctx.lineWidth = 1;

    this.ctx.restore();

    // Draw the live in-progress preview shape (only if overlayCanvas is NOT enabled)
    if (!this.overlayCanvas && (this.previewShape || this.previewPencilPoints.length > 1)) {
      this.ctx.save();
      this.ctx.setTransform(
        this.scale,
        0,
        0,
        this.scale,
        -this.panX * this.scale,
        -this.panY * this.scale,
      );

      const previewStyle = this.activeStyle;
      this.ctx.strokeStyle = previewStyle.strokeColor;
      this.ctx.lineWidth = previewStyle.strokeWidth / this.scale;
      this.ctx.globalAlpha = previewStyle.opacity;
      if (previewStyle.strokeStyle === "dashed") {
        this.ctx.setLineDash([10 / this.scale, 5 / this.scale]);
      } else if (previewStyle.strokeStyle === "dotted") {
        this.ctx.setLineDash([2 / this.scale, 4 / this.scale]);
      } else {
        this.ctx.setLineDash([]);
      }
      this.ctx.fillStyle = previewStyle.fillColor;

      const ps = this.previewShape;
      if (ps?.type === "rect") {
        if (previewStyle.fillColor !== "transparent") {
          this.ctx.fillRect(ps.x, ps.y, ps.width, ps.height);
        }
        this.ctx.strokeRect(ps.x, ps.y, ps.width, ps.height);
      } else if (ps?.type === "diamond") {
        const cx = ps.x + ps.width / 2;
        const cy = ps.y + ps.height / 2;
        this.ctx.beginPath();
        this.ctx.moveTo(cx, ps.y);
        this.ctx.lineTo(ps.x + ps.width, cy);
        this.ctx.lineTo(cx, ps.y + ps.height);
        this.ctx.lineTo(ps.x, cy);
        this.ctx.closePath();
        if (previewStyle.fillColor !== "transparent") this.ctx.fill();
        this.ctx.stroke();
      } else if (ps?.type === "circle") {
        if (previewStyle.fillColor !== "transparent") {
          this.ctx.beginPath();
          this.ctx.arc(ps.centerX, ps.centerY, Math.abs(ps.radius), 0, Math.PI * 2);
          this.ctx.fill();
          this.ctx.closePath();
        }
        this.ctx.beginPath();
        this.ctx.arc(ps.centerX, ps.centerY, Math.abs(ps.radius), 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.closePath();
      } else if (ps?.type === "line") {
        this.ctx.beginPath();
        this.ctx.moveTo(ps.x1, ps.y1);
        this.ctx.lineTo(ps.x2, ps.y2);
        this.ctx.stroke();
      } else if (ps?.type === "arrow") {
        this.ctx.beginPath();
        this.ctx.moveTo(ps.x1, ps.y1);
        this.ctx.lineTo(ps.x2, ps.y2);
        this.ctx.stroke();
        this.drawArrowhead(ps.x1, ps.y1, ps.x2, ps.y2);
      } else if (this.previewPencilPoints.length > 1) {
        this.drawPencilShape(this.previewPencilPoints);
      }

      this.ctx.restore();
    }

    // Draw the minimap after every canvas redraw
    this.drawMinimap();

    // Draw remote cursors in screen space (only if overlayCanvas is NOT enabled)
    if (!this.overlayCanvas) {
      this.drawRemoteCursors();
    }
  }

  /** Ultra high performance overlay rendering for 60+ FPS preview & cursors */
  public renderOverlay() {
    if (!this.overlayCtx || !this.overlayCanvas) return;
    const ctx = this.overlayCtx;
    ctx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);

    // 1. Draw live preview shape on overlay canvas
    if (this.previewShape || this.previewPencilPoints.length > 1) {
      ctx.save();
      ctx.setTransform(
        this.scale,
        0,
        0,
        this.scale,
        -this.panX * this.scale,
        -this.panY * this.scale,
      );

      const previewStyle = this.activeStyle;
      ctx.strokeStyle = previewStyle.strokeColor;
      ctx.lineWidth = previewStyle.strokeWidth / this.scale;
      ctx.globalAlpha = previewStyle.opacity;
      if (previewStyle.strokeStyle === "dashed") {
        ctx.setLineDash([10 / this.scale, 5 / this.scale]);
      } else if (previewStyle.strokeStyle === "dotted") {
        ctx.setLineDash([2 / this.scale, 4 / this.scale]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.fillStyle = previewStyle.fillColor;

      const ps = this.previewShape;
      if (ps?.type === "rect") {
        if (previewStyle.fillColor !== "transparent") {
          ctx.fillRect(ps.x, ps.y, ps.width, ps.height);
        }
        ctx.strokeRect(ps.x, ps.y, ps.width, ps.height);
      } else if (ps?.type === "diamond") {
        const cx = ps.x + ps.width / 2;
        const cy = ps.y + ps.height / 2;
        ctx.beginPath();
        ctx.moveTo(cx, ps.y);
        ctx.lineTo(ps.x + ps.width, cy);
        ctx.lineTo(cx, ps.y + ps.height);
        ctx.lineTo(ps.x, cy);
        ctx.closePath();
        if (previewStyle.fillColor !== "transparent") ctx.fill();
        ctx.stroke();
      } else if (ps?.type === "circle") {
        if (previewStyle.fillColor !== "transparent") {
          ctx.beginPath();
          ctx.arc(ps.centerX, ps.centerY, Math.abs(ps.radius), 0, Math.PI * 2);
          ctx.fill();
          ctx.closePath();
        }
        ctx.beginPath();
        ctx.arc(ps.centerX, ps.centerY, Math.abs(ps.radius), 0, Math.PI * 2);
        ctx.stroke();
        ctx.closePath();
      } else if (ps?.type === "line") {
        ctx.beginPath();
        ctx.moveTo(ps.x1, ps.y1);
        ctx.lineTo(ps.x2, ps.y2);
        ctx.stroke();
      } else if (ps?.type === "arrow") {
        ctx.beginPath();
        ctx.moveTo(ps.x1, ps.y1);
        ctx.lineTo(ps.x2, ps.y2);
        ctx.stroke();
        this.drawArrowhead(ps.x1, ps.y1, ps.x2, ps.y2, ctx);
      } else if (this.previewPencilPoints.length > 1) {
        this.drawPencilShape(this.previewPencilPoints, ctx);
      }

      ctx.restore();
    }

    // 2. Draw remote cursors at 60 FPS without redrawing static shapes
    this.drawRemoteCursors(ctx);
  }

  /** Register a minimap canvas element and attach its interaction handlers */
  public registerMinimap(canvas: HTMLCanvasElement) {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas.getContext("2d");
    canvas.addEventListener("mousedown", this.minimapMouseDownHandler);
    canvas.addEventListener("mousemove", this.minimapMouseMoveHandler);
    window.addEventListener("mouseup", this.minimapMouseUpHandler);
    // Draw immediately in case shapes are already loaded
    this.drawMinimap();
  }

  /** Get the combined bounding box of all shapes in world coordinates */
  private getAllShapesBounds(): { minX: number; minY: number; maxX: number; maxY: number } | null {
    if (this.existingShapes.length === 0) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const shape of this.existingShapes) {
      const b = this.getShapeBounds(shape);
      if (b.minX < minX) minX = b.minX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.maxY > maxY) maxY = b.maxY;
    }
    return { minX, minY, maxX, maxY };
  }

  /** Render the minimap overview */
  private drawMinimap(force = false) {
    if (!this.minimapCanvas || !this.minimapCtx) return;

    // During active interaction (drawing, dragging, panning, erasing), throttle minimap to 250ms
    const isInteracting = this.interaction.kind !== "idle";
    const minInterval = isInteracting ? 250 : 100;

    const now = Date.now();
    if (!force && !this.isDraggingMinimap && now - this.lastMinimapDraw < minInterval) {
      return;
    }
    this.lastMinimapDraw = now;

    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    const mc = this.minimapCtx;

    // Clear
    mc.clearRect(0, 0, mw, mh);
    mc.fillStyle = this.minimapBg;
    mc.fillRect(0, 0, mw, mh);

    // Viewport bounds in world space
    const vpMinX = this.panX;
    const vpMinY = this.panY;
    const vpMaxX = this.panX + this.canvas.width / this.scale;
    const vpMaxY = this.panY + this.canvas.height / this.scale;

    // Combine shape bounds and viewport bounds so both fit in the minimap
    const shapeBounds = this.getAllShapesBounds();
    const worldMinX = Math.min(shapeBounds?.minX ?? vpMinX, vpMinX) - 40;
    const worldMinY = Math.min(shapeBounds?.minY ?? vpMinY, vpMinY) - 40;
    const worldMaxX = Math.max(shapeBounds?.maxX ?? vpMaxX, vpMaxX) + 40;
    const worldMaxY = Math.max(shapeBounds?.maxY ?? vpMaxY, vpMaxY) + 40;

    const worldW = worldMaxX - worldMinX;
    const worldH = worldMaxY - worldMinY;
    if (worldW === 0 || worldH === 0) return;

    // Scale to fit in minimap while preserving aspect ratio
    const padding = 8;
    const availW = mw - padding * 2;
    const availH = mh - padding * 2;
    const scaleX = availW / worldW;
    const scaleY = availH / worldH;
    const ms = Math.min(scaleX, scaleY);

    // Centering offsets
    const offsetX = padding + (availW - worldW * ms) / 2;
    const offsetY = padding + (availH - worldH * ms) / 2;

    // Helper: world -> minimap pixel
    const toMinimap = (wx: number, wy: number) => ({
      x: offsetX + (wx - worldMinX) * ms,
      y: offsetY + (wy - worldMinY) * ms,
    });

    // Draw shapes as filled blobs
    mc.save();
    for (const shape of this.existingShapes) {
      const color = shape.style?.strokeColor ?? this.defaultStrokeColor;
      mc.strokeStyle = color;
      mc.fillStyle = color;
      mc.globalAlpha = 0.6;
      mc.lineWidth = Math.max(1, (shape.style?.strokeWidth ?? 2) * ms);

      if (shape.type === "rect") {
        const tl = toMinimap(shape.x, shape.y);
        const w = shape.width * ms;
        const h = shape.height * ms;
        if (shape.style?.fillColor && shape.style.fillColor !== "transparent") {
          mc.fillStyle = shape.style.fillColor;
          mc.fillRect(tl.x, tl.y, w, h);
        }
        mc.strokeRect(tl.x, tl.y, w, h);
      } else if (shape.type === "circle") {
        const c = toMinimap(shape.centerX, shape.centerY);
        mc.beginPath();
        mc.arc(c.x, c.y, Math.abs(shape.radius) * ms, 0, Math.PI * 2);
        mc.stroke();
      } else if (shape.type === "line" || shape.type === "arrow") {
        const p1 = toMinimap(shape.x1, shape.y1);
        const p2 = toMinimap(shape.x2, shape.y2);
        mc.beginPath();
        mc.moveTo(p1.x, p1.y);
        mc.lineTo(p2.x, p2.y);
        mc.stroke();
      } else if (shape.type === "pencil" && shape.points.length > 1) {
        mc.beginPath();
        const first = toMinimap(shape.points[0]!.x, shape.points[0]!.y);
        mc.moveTo(first.x, first.y);
        for (let i = 1; i < shape.points.length; i++) {
          const pt = toMinimap(shape.points[i]!.x, shape.points[i]!.y);
          mc.lineTo(pt.x, pt.y);
        }
        mc.stroke();
      } else if (shape.type === "text") {
        const pos = toMinimap(shape.x, shape.y);
        mc.fillStyle = color;
        mc.font = `${Math.max(6, 10 * ms)}px sans-serif`;
        mc.fillText(shape.text.substring(0, 12), pos.x, pos.y);
      }
    }
    mc.restore();

    // Draw viewport rectangle
    const vptl = toMinimap(vpMinX, vpMinY);
    const vpbr = toMinimap(vpMaxX, vpMaxY);
    mc.save();
    mc.strokeStyle = "rgba(99, 179, 237, 0.9)";
    mc.lineWidth = 1.5;
    mc.setLineDash([3, 2]);
    mc.fillStyle = "rgba(99, 179, 237, 0.08)";
    mc.fillRect(vptl.x, vptl.y, vpbr.x - vptl.x, vpbr.y - vptl.y);
    mc.strokeRect(vptl.x, vptl.y, vpbr.x - vptl.x, vpbr.y - vptl.y);
    mc.restore();

    // Store mapping data for click-to-pan
    this._minimapWorldMinX = worldMinX;
    this._minimapWorldMinY = worldMinY;
    this._minimapMs = ms;
    this._minimapOffsetX = offsetX;
    this._minimapOffsetY = offsetY;
  }

  // Stored minimap-to-world mapping (refreshed on every drawMinimap call)
  private _minimapWorldMinX = 0;
  private _minimapWorldMinY = 0;
  private _minimapMs = 1;
  private _minimapOffsetX = 0;
  private _minimapOffsetY = 0;

  /** Convert a minimap pixel position to world coordinates */
  private minimapToWorld(mx: number, my: number) {
    return {
      x: (mx - this._minimapOffsetX) / this._minimapMs + this._minimapWorldMinX,
      y: (my - this._minimapOffsetY) / this._minimapMs + this._minimapWorldMinY,
    };
  }

  /** Pan main canvas so that a world point is at the center of the viewport */
  private panToWorld(wx: number, wy: number) {
    this.panX = wx - this.canvas.width / this.scale / 2;
    this.panY = wy - this.canvas.height / this.scale / 2;
    this.clearCanvas();
  }

  private minimapRect = { left: 0, top: 0, width: 0, height: 0 };

  private updateMinimapRect() {
    if (this.minimapCanvas) {
      const r = this.minimapCanvas.getBoundingClientRect();
      this.minimapRect = { left: r.left, top: r.top, width: r.width, height: r.height };
    }
  }

  // Minimap mouse handlers
  private minimapMouseDownHandler = (e: MouseEvent) => {
    e.preventDefault();
    this.isDraggingMinimap = true;
    this.updateMinimapRect();
    const world = this.minimapToWorld(e.clientX - this.minimapRect.left, e.clientY - this.minimapRect.top);
    this.panToWorld(world.x, world.y);
  };

  private minimapMouseMoveHandler = (e: MouseEvent) => {
    if (!this.isDraggingMinimap) return;
    const world = this.minimapToWorld(e.clientX - this.minimapRect.left, e.clientY - this.minimapRect.top);
    this.panToWorld(world.x, world.y);
  };

  private minimapMouseUpHandler = () => {
    this.isDraggingMinimap = false;
  };

  // --- Keyboard handlers for space-to-pan ---

  keyDownHandler = (e: KeyboardEvent) => {
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")) {
      return;
    }

    if (e.code === "Space" && !this.spacePressed) {
      this.spacePressed = true;
      this.canvas.style.cursor = "grab";
      e.preventDefault();
    }

    // Undo: Ctrl+Z
    if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
      e.preventDefault();
      this.undo();
      this.safeSend(
        JSON.stringify({
          type: "undo",
          shapes: this.existingShapes,
          roomId: this.roomId,
        }),
      );
    }

    // Redo: Ctrl+Y or Ctrl+Shift+Z
    if (
      (e.ctrlKey || e.metaKey) &&
      (e.key === "y" || (e.key === "z" && e.shiftKey))
    ) {
      e.preventDefault();
      this.redo();
      this.safeSend(
        JSON.stringify({
          type: "redo",
          shapes: this.existingShapes,
          roomId: this.roomId,
        }),
      );
    }

    // Delete selected shape
    if (
      (e.key === "Delete" || e.key === "Backspace") &&
      this.selectedShapeIndex !== null
    ) {
      e.preventDefault();
      const index = this.selectedShapeIndex;
      const deletedShape = this.existingShapes[index]!;
      this.existingShapes.splice(index, 1);
      this.safeSend(
        JSON.stringify({
          type: "delete_shape",
          shapeId: deletedShape?.id,
          shapeSeed: deletedShape?.seed,
          shapeIndex: index,
          shapes: this.existingShapes,
          roomId: this.roomId,
        }),
      );
      this.selectedShapeIndex = null;
      this.pushHistory();
      this.clearCanvas();
    }

    // Tool shortcuts (V, H, R, D, E, A, L, P, T, X) when no modifier keys are pressed
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === "v") {
        this.setTool("select");
      } else if (key === "h") {
        this.setTool("hand");
      } else if (key === "r") {
        this.setTool("rect");
      } else if (key === "d") {
        this.setTool("diamond");
      } else if (key === "e") {
        this.setTool("circle");
      } else if (key === "a") {
        this.setTool("arrow");
      } else if (key === "l") {
        this.setTool("line");
      } else if (key === "p") {
        this.setTool("pencil");
      } else if (key === "t") {
        this.setTool("text");
      } else if (key === "x") {
        this.setTool("eraser");
      }
    }
  };

  keyUpHandler = (e: KeyboardEvent) => {
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")) {
      return;
    }

    if (e.code === "Space") {
      this.spacePressed = false;
      if (this.interaction.kind !== "panning") {
        this.canvas.style.cursor = "default";
      }
    }
  };

  // --- Wheel handler for zoom ---

  private lastZoomNotify = 0;
  private canvasRect = { left: 0, top: 0, width: 0, height: 0 };

  public updateCanvasRect() {
    if (this.canvas) {
      const r = this.canvas.getBoundingClientRect();
      this.canvasRect = { left: r.left, top: r.top, width: r.width, height: r.height };
    }
  }

  private notifyZoomChange(force = false) {
    if (!this.onZoomChange) return;
    const now = Date.now();
    if (!force && now - this.lastZoomNotify < 80) return;
    this.lastZoomNotify = now;
    this.onZoomChange(this.scale);
  }

  /** Apply a zoom factor anchored to the center of the viewport */
  private applyZoom(newScale: number) {
    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;
    const worldBefore = this.screenToWorld(centerX, centerY);
    this.scale = Math.min(Math.max(newScale, 0.05), 20);
    const worldAfter = this.screenToWorld(centerX, centerY);
    this.panX -= worldAfter.x - worldBefore.x;
    this.panY -= worldAfter.y - worldBefore.y;
    this.clearCanvas();
    this.notifyZoomChange(true);
  }

  public getScale(): number {
    return this.scale;
  }

  public zoomIn() {
    this.applyZoom(this.scale * 1.25);
  }

  public zoomOut() {
    this.applyZoom(this.scale / 1.25);
  }

  public resetZoom() {
    this.scale = 1;
    this.panX = 0;
    this.panY = 0;
    this.clearCanvas();
    this.notifyZoomChange(true);
  }

  public fitToScreen() {
    const bounds = this.getAllShapesBounds();
    if (!bounds) {
      this.resetZoom();
      return;
    }
    const padding = 60;
    const worldW = bounds.maxX - bounds.minX + padding * 2;
    const worldH = bounds.maxY - bounds.minY + padding * 2;
    const scaleX = this.canvas.width / worldW;
    const scaleY = this.canvas.height / worldH;
    this.scale = Math.min(Math.max(Math.min(scaleX, scaleY), 0.05), 20);
    this.panX = bounds.minX - padding;
    this.panY = bounds.minY - padding;
    this.clearCanvas();
    this.notifyZoomChange(true);
  }

  wheelHandler = (e: WheelEvent) => {
    e.preventDefault();

    const mouseX = e.clientX - this.canvasRect.left;
    const mouseY = e.clientY - this.canvasRect.top;

    // World position under the cursor before zoom
    const worldBefore = this.screenToWorld(mouseX, mouseY);

    // Apply zoom (clamp between 0.05x and 20x)
    const zoomFactor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    this.scale = Math.min(Math.max(this.scale * zoomFactor, 0.05), 20);

    // World position under the cursor after zoom (with old panX/panY)
    const worldAfter = this.screenToWorld(mouseX, mouseY);

    // Adjust pan so the world point under cursor stays fixed
    this.panX -= worldAfter.x - worldBefore.x;
    this.panY -= worldAfter.y - worldBefore.y;

    this.clearCanvas();
    this.notifyZoomChange(false);
  };

  // --- Mouse handlers ---

  /** Delete the topmost shape at the given world coordinates (used by eraser). */
  private eraseShapeAt(worldX: number, worldY: number) {
    const hitIndex = this.findShapeAt(worldX, worldY);
    if (hitIndex !== null) {
      const deletedShape = this.existingShapes[hitIndex]!;
      this.existingShapes.splice(hitIndex, 1);
      if (this.interaction.kind === "erasing") {
        this.interaction = { kind: "erasing", erasedAny: true };
      }
      this.safeSend(
        JSON.stringify({
          type: "delete_shape",
          shapeId: deletedShape?.id,
          shapeSeed: deletedShape?.seed,
          shapeIndex: hitIndex,
          shapes: this.existingShapes,
          roomId: this.roomId,
        }),
      );
      this.clearCanvas();
    }
  }

  mouseDownHandler = (e: MouseEvent) => {
    const screenX = e.clientX - this.canvasRect.left;
    const screenY = e.clientY - this.canvasRect.top;

    // Middle mouse button (button === 1), space held, OR Hand (Pan) tool: start panning canvas
    if (e.button === 1 || this.spacePressed || this.selectedTool === "hand") {
      const cause = e.button === 1 ? "middle" : this.spacePressed ? "space" : "hand";
      this.interaction = { kind: "panning", cause };
      this.lastPanX = e.clientX;
      this.lastPanY = e.clientY;
      this.canvas.style.cursor = "grabbing";
      e.preventDefault();
      return;
    }

    const world = this.screenToWorld(screenX, screenY);

    // Select tool: hit-test for selection or start dragging shapes
    if (this.selectedTool === "select") {
      const hitIndex = this.findShapeAt(world.x, world.y);
      if (hitIndex !== null) {
        this.selectedShapeIndex = hitIndex;
        this.triggerSelectionCallback();
        this.interaction = { kind: "dragging" };
        // Store offset from click to shape origin for smooth dragging
        const shape = this.existingShapes[hitIndex]!;
        const bounds = this.getShapeBounds(shape);
        this.dragOffsetX = world.x - bounds.minX;
        this.dragOffsetY = world.y - bounds.minY;
        this.canvas.style.cursor = "grabbing";
      } else {
        this.selectedShapeIndex = null;
        this.triggerSelectionCallback();
        this.interaction = { kind: "idle" };
        this.canvas.style.cursor = "default";
      }
      this.clearCanvas();
      return;
    }

    // Eraser tool: start erasing (works on click and drag)
    if (this.selectedTool === "eraser") {
      this.interaction = { kind: "erasing", erasedAny: false };
      this.eraseShapeAt(world.x, world.y);
      return;
    }

    // Text tool: single-click to place text input overlay
    if (this.selectedTool === "text") {
      this.createTextShapeAt(e.clientX, e.clientY);
      return;
    }

    // Normal drawing
    this.interaction = { kind: "drawing" };
    this.startX = world.x;
    this.startY = world.y;

    // Start collecting pencil points
    if (this.selectedTool === "pencil") {
      this.currentPencilPoints = [{ x: world.x, y: world.y }];
    }
  };

  mouseUpHandler = (e: MouseEvent) => {
    // End erasing drag — push one history entry for the whole drag
    if (this.interaction.kind === "erasing") {
      const erasedAny = this.interaction.erasedAny;
      this.interaction = { kind: "idle" };
      if (erasedAny) {
        this.pushHistory();
      }
      return;
    }

    // End panning
    if (this.interaction.kind === "panning") {
      const cause = this.interaction.cause;
      this.interaction = { kind: "idle" };
      this.canvas.style.cursor =
        this.spacePressed || this.selectedTool === "hand" || cause === "space" || cause === "hand"
          ? "grab"
          : "default";
      return;
    }

    // End dragging a selected shape
    if (this.interaction.kind === "dragging") {
      this.interaction = { kind: "idle" };
      this.canvas.style.cursor = this.selectedTool === "select" ? "grab" : "default";
      this.pushHistory();
      // Broadcast the moved shape with timestamp for LWW conflict resolution
      if (this.selectedShapeIndex !== null) {
        const shape = this.existingShapes[this.selectedShapeIndex]!;
        const now = Date.now();
        shape.updatedAt = now;
        this.safeSend(
          JSON.stringify({
            type: "move_shape",
            shapeIndex: this.selectedShapeIndex,
            shape,
            shapes: this.existingShapes,
            timestamp: now,
            roomId: this.roomId,
          }),
        );
      }
      return;
    }

    if (this.interaction.kind !== "drawing") return;
    this.interaction = { kind: "idle" };

    // Clear the live preview now that drawing is complete
    this.previewShape = null;
    this.previewPencilPoints = [];

    const screenX = e.clientX - this.canvasRect.left;
    const screenY = e.clientY - this.canvasRect.top;
    const world = this.screenToWorld(screenX, screenY);
    const endX = world.x;
    const endY = world.y;
    const width = endX - this.startX;
    const height = endY - this.startY;

    const selectedTool = this.selectedTool;
    let shape: Shape | null = null;
    const now = Date.now();

    if (selectedTool === "rect") {
      shape = {
        type: "rect",
        x: this.startX,
        y: this.startY,
        height,
        width,
        style: { ...this.activeStyle },
        seed: Math.floor(Math.random() * 2000000000),
        updatedAt: now,
      };
    } else if (selectedTool === "diamond") {
      shape = {
        type: "diamond",
        x: this.startX,
        y: this.startY,
        height,
        width,
        style: { ...this.activeStyle },
        seed: Math.floor(Math.random() * 2000000000),
        updatedAt: now,
      };
    } else if (selectedTool === "circle") {
      const radius = Math.max(Math.abs(width), Math.abs(height)) / 2;
      shape = {
        type: "circle",
        radius,
        centerX: this.startX + (width > 0 ? radius : -radius),
        centerY: this.startY + (height > 0 ? radius : -radius),
        style: { ...this.activeStyle },
        seed: Math.floor(Math.random() * 2000000000),
        updatedAt: now,
      };
    } else if (selectedTool === "pencil") {
      // Add the final point and use the accumulated points
      this.currentPencilPoints.push({ x: endX, y: endY });
      shape = {
        type: "pencil",
        points: [...this.currentPencilPoints],
        style: { ...this.activeStyle },
        seed: Math.floor(Math.random() * 2000000000),
        updatedAt: now,
      };
      this.currentPencilPoints = [];
    } else if (selectedTool === "line") {
      shape = {
        type: "line",
        x1: this.startX,
        y1: this.startY,
        x2: endX,
        y2: endY,
        style: { ...this.activeStyle },
        seed: Math.floor(Math.random() * 2000000000),
        updatedAt: now,
      };
    } else if (selectedTool === "arrow") {
      shape = {
        type: "arrow",
        x1: this.startX,
        y1: this.startY,
        x2: endX,
        y2: endY,
        style: { ...this.activeStyle },
        seed: Math.floor(Math.random() * 2000000000),
        updatedAt: now,
      };
    }

    if (!shape) {
      return;
    }

    this.existingShapes.push(shape);
    this.pushHistory();

    this.safeSend(
      JSON.stringify({
        type: "chat",
        message: JSON.stringify({ shape }),
        roomId: this.roomId,
      }),
    );

    this.clearCanvas();
    if (this.overlayCanvas) {
      this.requestOverlayRender();
    }
  };

  /** Broadcast the local cursor position (throttled to ~30fps) */
  private broadcastCursor(screenX: number, screenY: number) {
    const now = Date.now();
    if (now - this.lastCursorBroadcast < this.CURSOR_THROTTLE_MS) return;
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    this.lastCursorBroadcast = now;
    this.safeSend(
      JSON.stringify({
        type: "cursor",
        userId: this.userId,
        name: this.userName,
        x: screenX,
        y: screenY,
        roomId: this.roomId,
      }),
    );
  }

  mouseMoveHandler = (e: MouseEvent) => {
    const screenX = e.clientX - this.canvasRect.left;
    const screenY = e.clientY - this.canvasRect.top;

    // Broadcast cursor position (throttled)
    this.broadcastCursor(screenX, screenY);

    // Handle panning
    if (this.interaction.kind === "panning") {
      const dx = e.clientX - this.lastPanX;
      const dy = e.clientY - this.lastPanY;
      this.panX -= dx / this.scale;
      this.panY -= dy / this.scale;
      this.lastPanX = e.clientX;
      this.lastPanY = e.clientY;
      this.clearCanvas();
      return;
    }

    // Handle dragging a selected shape
    if (this.interaction.kind === "dragging" && this.selectedShapeIndex !== null) {
      const world = this.screenToWorld(screenX, screenY);
      const shape = this.existingShapes[this.selectedShapeIndex]!;
      const bounds = this.getShapeBounds(shape);
      const newMinX = world.x - this.dragOffsetX;
      const newMinY = world.y - this.dragOffsetY;
      const dx = newMinX - bounds.minX;
      const dy = newMinY - bounds.minY;
      this.moveShape(shape, dx, dy);
      this.canvas.style.cursor = "grabbing";
      this.clearCanvas();
      return;
    }

    // Dynamic hover cursor when using select tool over shapes
    if (this.selectedTool === "select" && this.interaction.kind !== "dragging") {
      const world = this.screenToWorld(screenX, screenY);
      const hit = this.findShapeAt(world.x, world.y);
      this.canvas.style.cursor = hit !== null ? "grab" : "default";
    }

    // Eraser drag: erase any shape the cursor passes over
    if (this.interaction.kind === "erasing") {
      const world = this.screenToWorld(screenX, screenY);
      this.eraseShapeAt(world.x, world.y);
      return;
    }

    if (this.interaction.kind !== "drawing") return;

    const world = this.screenToWorld(screenX, screenY);
    const currentX = world.x;
    const currentY = world.y;
    const width = currentX - this.startX;
    const height = currentY - this.startY;

    const selectedTool = this.selectedTool;

    // Update live preview state so renderCanvas() picks it up on next RAF tick
    if (selectedTool === "pencil") {
      const lastP = this.currentPencilPoints[this.currentPencilPoints.length - 1];
      if (!lastP || Math.hypot(currentX - lastP.x, currentY - lastP.y) >= 2) {
        this.currentPencilPoints.push({ x: currentX, y: currentY });
        this.previewShape = null;
        this.previewPencilPoints = [...this.currentPencilPoints];
      }
    } else if (selectedTool === "rect") {
      this.previewPencilPoints = [];
      this.previewShape = {
        type: "rect",
        x: this.startX,
        y: this.startY,
        width,
        height,
        style: { ...this.activeStyle },
      };
    } else if (selectedTool === "diamond") {
      this.previewPencilPoints = [];
      this.previewShape = {
        type: "diamond",
        x: this.startX,
        y: this.startY,
        width,
        height,
        style: { ...this.activeStyle },
      };
    } else if (selectedTool === "circle") {
      const radius = Math.max(Math.abs(width), Math.abs(height)) / 2;
      this.previewPencilPoints = [];
      this.previewShape = {
        type: "circle",
        radius,
        centerX: this.startX + (width > 0 ? radius : -radius),
        centerY: this.startY + (height > 0 ? radius : -radius),
        style: { ...this.activeStyle },
      };
    } else if (selectedTool === "line") {
      this.previewPencilPoints = [];
      this.previewShape = {
        type: "line",
        x1: this.startX,
        y1: this.startY,
        x2: currentX,
        y2: currentY,
        style: { ...this.activeStyle },
      };
    } else if (selectedTool === "arrow") {
      this.previewPencilPoints = [];
      this.previewShape = {
        type: "arrow",
        x1: this.startX,
        y1: this.startY,
        x2: currentX,
        y2: currentY,
        style: { ...this.activeStyle },
      };
    }

    // Request a render — preview drawn at 60+ FPS on overlay canvas
    if (this.overlayCanvas) {
      this.requestOverlayRender();
    } else {
      this.requestRender();
    }
  };

  createTextShapeAt = (clientX: number, clientY: number) => {
    const screenX = clientX - this.canvasRect.left;
    const screenY = clientY - this.canvasRect.top;
    const world = this.screenToWorld(screenX, screenY);

    const fontSize = Math.round(20 * this.scale);
    const strokeColor = this.activeStyle.strokeColor || "#ffffff";

    // Invisible sizing ruler to measure text width dynamically
    const ruler = document.createElement("span");
    ruler.style.cssText = `
      position: fixed;
      visibility: hidden;
      white-space: pre;
      font: ${fontSize}px 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      letter-spacing: 0.01em;
      pointer-events: none;
    `;
    document.body.appendChild(ruler);

    const input = document.createElement("input");
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;

    const minWidth = Math.max(4, fontSize);

    Object.assign(input.style, {
      position: "fixed",
      left: `${clientX}px`,
      top: `${clientY - fontSize * 0.85}px`,
      minWidth: `${minWidth}px`,
      width: `${minWidth}px`,
      font: `${fontSize}px 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`,
      letterSpacing: "0.01em",
      lineHeight: "1.2",
      color: strokeColor,
      background: "transparent",
      border: "none",
      borderBottom: `2px solid ${strokeColor}`,
      outline: "none",
      padding: "0",
      margin: "0",
      boxSizing: "border-box" as any,
      caretColor: strokeColor,
      zIndex: "9999",
      overflow: "hidden",
      whiteSpace: "pre",
    });

    // Auto-resize width as user types
    const resize = () => {
      ruler.textContent = input.value || " ";
      const w = ruler.getBoundingClientRect().width;
      input.style.width = `${Math.max(minWidth, Math.ceil(w) + 2)}px`;
    };
    input.addEventListener("input", resize);

    document.body.appendChild(input);
    setTimeout(() => { input.focus(); resize(); }, 0);

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      const text = input.value;
      document.body.removeChild(input);
      document.body.removeChild(ruler);

      if (text.trim()) {
        const newShape: Shape = {
          type: "text",
          x: world.x,
          y: world.y,
          text,
          style: { ...this.activeStyle },
          seed: Math.floor(Math.random() * 2000000000),
          updatedAt: Date.now(),
        };
        this.existingShapes.push(newShape);
        this.pushHistory();

        this.safeSend(
          JSON.stringify({
            type: "chat",
            message: JSON.stringify({ shape: newShape }),
            roomId: this.roomId,
          }),
        );

        this.clearCanvas();
      }
    };

    input.addEventListener("blur", finish);
    input.addEventListener("keydown", (event) => {
      // Allow space, backspace and all normal typing to pass through
      event.stopPropagation();
      if (event.key === "Enter") {
        finish();
      } else if (event.key === "Escape") {
        finished = true;
        document.body.removeChild(input);
        document.body.removeChild(ruler);
      }
    });
  };

  // --- Touch handlers ---

  touchStartHandler = (e: TouchEvent) => {
    // If there is 1 touch, treat it as a mousedown event
    if (e.touches.length === 1) {
      const touch = e.touches[0]!;
      this.touchKind = "touching";
      this.lastTouchX = touch.clientX;
      this.lastTouchY = touch.clientY;

      const mouseEvent = new MouseEvent("mousedown", {
        clientX: touch.clientX,
        clientY: touch.clientY,
        button: 0,
      });
      this.mouseDownHandler(mouseEvent);
    } else if (e.touches.length === 2) {
      // Transition to pinch-to-zoom
      // 1. Cancel single touch draw/drag/pan state
      if (this.interaction.kind !== "idle") {
        const mouseEvent = new MouseEvent("mouseup", {
          clientX: this.lastTouchX,
          clientY: this.lastTouchY,
          button: 0,
        });
        this.mouseUpHandler(mouseEvent);
      }
      this.touchKind = "pinching";

      const t1 = e.touches[0]!;
      const t2 = e.touches[1]!;

      // Calculate initial distance and scale
      this.initialTouchDistance = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      this.initialScale = this.scale;

      // Calculate center point
      this.lastTouchCenter = {
        x: (t1.clientX + t2.clientX) / 2,
        y: (t1.clientY + t2.clientY) / 2,
      };
    }
  };

  touchMoveHandler = (e: TouchEvent) => {
    if (e.touches.length === 1 && this.touchKind === "touching") {
      const touch = e.touches[0]!;
      this.lastTouchX = touch.clientX;
      this.lastTouchY = touch.clientY;

      const mouseEvent = new MouseEvent("mousemove", {
        clientX: touch.clientX,
        clientY: touch.clientY,
      });
      this.mouseMoveHandler(mouseEvent);
      if (e.cancelable) {
        e.preventDefault();
      }
    } else if (e.touches.length === 2 && this.touchKind === "pinching") {
      const t1 = e.touches[0]!;
      const t2 = e.touches[1]!;

      // Current distance and center
      const currentDistance = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const currentCenter = {
        x: (t1.clientX + t2.clientX) / 2,
        y: (t1.clientY + t2.clientY) / 2,
      };

      if (this.initialTouchDistance > 0) {
        const factor = currentDistance / this.initialTouchDistance;
        
        // Center in canvas coordinates
        const canvasCenterX = currentCenter.x - this.canvasRect.left;
        const canvasCenterY = currentCenter.y - this.canvasRect.top;

        // Save world coordinates before zoom
        const worldBefore = this.screenToWorld(canvasCenterX, canvasCenterY);

        // Adjust scale
        this.scale = Math.min(Math.max(this.initialScale * factor, 0.05), 20);

        // Calculate world coordinates after zoom
        const worldAfter = this.screenToWorld(canvasCenterX, canvasCenterY);

        // Shift pan to keep the center under the fingers stable
        this.panX -= worldAfter.x - worldBefore.x;
        this.panY -= worldAfter.y - worldBefore.y;
      }

      // Also pan the screen if fingers moved together (two-finger drag)
      if (this.lastTouchCenter) {
        const dx = currentCenter.x - this.lastTouchCenter.x;
        const dy = currentCenter.y - this.lastTouchCenter.y;
        this.panX -= dx / this.scale;
        this.panY -= dy / this.scale;
      }

      this.lastTouchCenter = currentCenter;
      this.clearCanvas();
      this.notifyZoomChange(false);

      if (e.cancelable) {
        e.preventDefault();
      }
    }
  };

  touchEndHandler = (e: TouchEvent) => {
    if (this.touchKind === "touching") {
      this.touchKind = "idle";
      const mouseEvent = new MouseEvent("mouseup", {
        clientX: this.lastTouchX,
        clientY: this.lastTouchY,
        button: 0,
      });
      this.mouseUpHandler(mouseEvent);
    }
    
    if (this.touchKind === "pinching") {
      // If we still have 1 finger on screen, transition back to touching
      if (e.touches.length === 1) {
        this.touchKind = "touching";
        const touch = e.touches[0]!;
        this.lastTouchX = touch.clientX;
        this.lastTouchY = touch.clientY;

        const mouseEvent = new MouseEvent("mousedown", {
          clientX: touch.clientX,
          clientY: touch.clientY,
          button: 0,
        });
        this.mouseDownHandler(mouseEvent);
      } else if (e.touches.length === 0) {
        this.touchKind = "idle";
        this.lastTouchCenter = null;
      }
    }
  };

  /**
   * Export the current canvas content as a PNG file download.
   * Renders all shapes to an offscreen canvas sized to the content bounding box
   * (with padding), with no selection highlights, remote cursors, or minimap.
   */
  public exportAsPNG(filename = "canvas.png") {
    const PADDING = 40;
    const MIN_SIZE = 200;

    // Compute bounding box of all shapes (world coordinates)
    const bounds = this.getAllShapesBounds();

    // Determine offscreen canvas dimensions
    let worldMinX: number, worldMinY: number, worldWidth: number, worldHeight: number;
    if (bounds) {
      worldMinX = bounds.minX - PADDING;
      worldMinY = bounds.minY - PADDING;
      worldWidth = Math.max(bounds.maxX - bounds.minX + PADDING * 2, MIN_SIZE);
      worldHeight = Math.max(bounds.maxY - bounds.minY + PADDING * 2, MIN_SIZE);
    } else {
      // Empty canvas — export a blank canvas showing the current viewport
      worldMinX = this.panX;
      worldMinY = this.panY;
      worldWidth = this.canvas.width / this.scale;
      worldHeight = this.canvas.height / this.scale;
    }

    // Create an offscreen canvas at 2× resolution for crisp exports
    const pixelRatio = 2;
    const offscreen = document.createElement("canvas");
    offscreen.width = Math.ceil(worldWidth * pixelRatio);
    offscreen.height = Math.ceil(worldHeight * pixelRatio);

    const offCtx = offscreen.getContext("2d")!;

    // Background (matches the live canvas theme)
    offCtx.fillStyle = this.canvasBg;
    offCtx.fillRect(0, 0, offscreen.width, offscreen.height);

    // Apply scale to map world coords → offscreen pixels
    offCtx.setTransform(pixelRatio, 0, 0, pixelRatio, -worldMinX * pixelRatio, -worldMinY * pixelRatio);

    // Build a temporary RoughJS canvas backed by the offscreen canvas
    const rc = rough.canvas(offscreen);

    // Draw every shape (clean — no selection, no cursors)
    this.existingShapes.forEach((shape) => {
      const style = shape.style || {
        strokeColor: this.defaultStrokeColor,
        fillColor: "transparent",
        strokeWidth: 2,
        opacity: 1,
        strokeStyle: "solid",
        roughness: 0,
      };

      offCtx.save();
      offCtx.globalAlpha = style.opacity;

      // Line dash
      if (style.strokeStyle === "dashed") {
        offCtx.setLineDash([10, 5]);
      } else if (style.strokeStyle === "dotted") {
        offCtx.setLineDash([2, 4]);
      } else {
        offCtx.setLineDash([]);
      }

      offCtx.strokeStyle = style.strokeColor;
      offCtx.fillStyle = style.fillColor;
      offCtx.lineWidth = style.strokeWidth;

      const strokeLineDash =
        style.strokeStyle === "dashed"
          ? [10, 5]
          : style.strokeStyle === "dotted"
            ? [2, 4]
            : undefined;

      const seedValue =
        shape.seed ||
        Math.floor(
          Math.abs(
            (shape.type === "rect"
              ? shape.x * 31 + shape.y
              : shape.type === "circle"
                ? shape.centerX * 31 + shape.centerY
                : shape.type === "line" || shape.type === "arrow"
                  ? shape.x1 * 31 + shape.y1
                  : shape.type === "pencil" && shape.points.length > 0
                    ? shape.points[0]!.x * 31 + shape.points[0]!.y
                    : 12345) % 2000000000,
          ),
        ) || 1;

      const roughOptions = {
        seed: seedValue,
        roughness: style.roughness === 1 ? 1.5 : style.roughness === 2 ? 2.8 : 0,
        stroke: style.strokeColor,
        strokeWidth: style.strokeWidth,
        fill: style.fillColor === "transparent" ? undefined : style.fillColor,
        fillStyle: "solid" as const,
        strokeLineDash,
      };

      if (shape.type === "rect") {
        if (style.roughness > 0) {
          rc.rectangle(shape.x, shape.y, shape.width, shape.height, roughOptions);
        } else {
          if (style.fillColor !== "transparent") {
            offCtx.fillRect(shape.x, shape.y, shape.width, shape.height);
          }
          offCtx.strokeRect(shape.x, shape.y, shape.width, shape.height);
        }
      } else if (shape.type === "circle") {
        if (style.roughness > 0) {
          rc.circle(shape.centerX, shape.centerY, Math.abs(shape.radius) * 2, roughOptions);
        } else {
          if (style.fillColor !== "transparent") {
            offCtx.beginPath();
            offCtx.arc(shape.centerX, shape.centerY, Math.abs(shape.radius), 0, Math.PI * 2);
            offCtx.fill();
            offCtx.closePath();
          }
          offCtx.beginPath();
          offCtx.arc(shape.centerX, shape.centerY, Math.abs(shape.radius), 0, Math.PI * 2);
          offCtx.stroke();
          offCtx.closePath();
        }
      } else if (shape.type === "pencil") {
        if (style.roughness > 0 && shape.points.length >= 2) {
          const pts = shape.points.map((p) => [p.x, p.y] as [number, number]);
          rc.curve(pts, roughOptions);
        } else {
          // Inline smooth pencil draw on offCtx
          const points = shape.points;
          if (points.length >= 2) {
            offCtx.beginPath();
            offCtx.moveTo(points[0]!.x, points[0]!.y);
            if (points.length === 2) {
              offCtx.lineTo(points[1]!.x, points[1]!.y);
            } else {
              for (let i = 1; i < points.length - 1; i++) {
                const midX = (points[i]!.x + points[i + 1]!.x) / 2;
                const midY = (points[i]!.y + points[i + 1]!.y) / 2;
                offCtx.quadraticCurveTo(points[i]!.x, points[i]!.y, midX, midY);
              }
              const last = points[points.length - 1]!;
              const secondLast = points[points.length - 2]!;
              offCtx.quadraticCurveTo(secondLast.x, secondLast.y, last.x, last.y);
            }
            offCtx.stroke();
          }
        }
      } else if (shape.type === "line") {
        if (style.roughness > 0) {
          rc.line(shape.x1, shape.y1, shape.x2, shape.y2, roughOptions);
        } else {
          offCtx.beginPath();
          offCtx.moveTo(shape.x1, shape.y1);
          offCtx.lineTo(shape.x2, shape.y2);
          offCtx.stroke();
        }
      } else if (shape.type === "arrow") {
        if (style.roughness > 0) {
          const headLength = 12;
          const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1);
          const wing1X = shape.x2 - headLength * Math.cos(angle - Math.PI / 6);
          const wing1Y = shape.y2 - headLength * Math.sin(angle - Math.PI / 6);
          const wing2X = shape.x2 - headLength * Math.cos(angle + Math.PI / 6);
          const wing2Y = shape.y2 - headLength * Math.sin(angle + Math.PI / 6);
          rc.line(shape.x1, shape.y1, shape.x2, shape.y2, roughOptions);
          rc.line(shape.x2, shape.y2, wing1X, wing1Y, roughOptions);
          rc.line(shape.x2, shape.y2, wing2X, wing2Y, roughOptions);
        } else {
          offCtx.beginPath();
          offCtx.moveTo(shape.x1, shape.y1);
          offCtx.lineTo(shape.x2, shape.y2);
          offCtx.stroke();
          // Arrowhead
          const headLength = 12;
          const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1);
          offCtx.beginPath();
          offCtx.moveTo(shape.x2, shape.y2);
          offCtx.lineTo(
            shape.x2 - headLength * Math.cos(angle - Math.PI / 6),
            shape.y2 - headLength * Math.sin(angle - Math.PI / 6),
          );
          offCtx.moveTo(shape.x2, shape.y2);
          offCtx.lineTo(
            shape.x2 - headLength * Math.cos(angle + Math.PI / 6),
            shape.y2 - headLength * Math.sin(angle + Math.PI / 6),
          );
          offCtx.stroke();
        }
      } else if (shape.type === "text") {
        offCtx.fillStyle = style.strokeColor;
        offCtx.font = "20px sans-serif";
        offCtx.textBaseline = "alphabetic";
        offCtx.fillText(shape.text, shape.x, shape.y);
      }

      offCtx.restore();
    });

    // Trigger download
    const link = document.createElement("a");
    link.download = filename;
    link.href = offscreen.toDataURL("image/png");
    link.click();
  }

  public getRemoteCursors(): Map<string, RemoteCursor> {
    return this.remoteCursors;
  }

  public panToScreenPosition(screenX: number, screenY: number) {
    const targetWorldX = (screenX - this.panX) / this.scale;
    const targetWorldY = (screenY - this.panY) / this.scale;

    this.panX = this.canvas.width / 2 - targetWorldX * this.scale;
    this.panY = this.canvas.height / 2 - targetWorldY * this.scale;

    this.clearCanvas();
  }

  initMouseHandlers() {
    this.canvas.addEventListener("mousedown", this.mouseDownHandler);
    this.canvas.addEventListener("mouseup", this.mouseUpHandler);
    this.canvas.addEventListener("mousemove", this.mouseMoveHandler);
    // Capture mouseup on window so eraser drag is cancelled even if mouse is
    // released outside the canvas bounds.
    window.addEventListener("mouseup", this.mouseUpHandler);
    // passive: false is required so wheelHandler can call preventDefault()
    this.canvas.addEventListener("wheel", this.wheelHandler, {
      passive: false,
    });
    this.canvas.addEventListener("touchstart", this.touchStartHandler, {
      passive: false,
    });
    this.canvas.addEventListener("touchmove", this.touchMoveHandler, {
      passive: false,
    });
    this.canvas.addEventListener("touchend", this.touchEndHandler, {
      passive: false,
    });
    this.canvas.addEventListener("touchcancel", this.touchEndHandler, {
      passive: false,
    });
    window.addEventListener("keydown", this.keyDownHandler);
    window.addEventListener("keyup", this.keyUpHandler);
  }
}

