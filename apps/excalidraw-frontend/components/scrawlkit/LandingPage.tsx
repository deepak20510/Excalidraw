"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { AnimatePresence, motion } from "motion/react";
import { InkField, SHAPES } from "./InkField";
import { Playground } from "./Playground";
import { Logo } from "./Logo";
import { magnetic, useReducedMotion, useSmoothScroll } from "./hooks";
import type { LandingProps } from "./types";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const STEPS = [
  { title: "Sketch it", body: "Draw boxes and arrows at the speed you think. Shapes keep their hand-drawn feel.", code: `board.add(rect({ id: "api", label: "API" }));\nboard.add(rect({ id: "db", label: "Postgres" }));` },
  { title: "Wire it", body: "Connect shapes by id. Arrows follow when you move things around.", code: `board.connect("api", "db", {\n  label: "reads",\n  style: "arrow",\n});` },
  { title: "Script it", body: "Every shape is typed data, so you can generate diagrams from your own code.", code: `services.forEach((s, i) =>\n  board.add(rect({ id: s.name, x: i * 240 }))\n);` },
  { title: "Ship it", body: "Export the scene to drop into docs, pull requests and design reviews.", code: `const png = await board.export("png");\nconst scene = board.toJSON();` },
];
const FEATURES = [
  {
    name: "Live rooms",
    tag: "WebSocket sync",
    items: [
      "Share any room name to collaborate live",
      "Named remote cursors & presence list",
      "Follow a teammate's viewport in one click",
    ],
  },
  {
    name: "RoughJS canvas",
    tag: "Vector engine",
    items: [
      "Rectangles, diamonds, ellipses, arrows & ink",
      "Solid, hatch & cross-hatch fill patterns",
      "Unlimited undo/redo & z-order layering",
    ],
  },
  {
    name: "Room controls",
    tag: "Admin & export",
    items: [
      "Editor and viewer role permissions",
      "Lock or unlock the board anytime",
      "Export crisp PNGs & command palette (⌘K)",
    ],
  },
];
const FAQ = [
  ["Is DraftBoard free to use?", "Yes. Create an account, spin up rooms by name, and collaborate with your team at no cost."],
  ["How do shared rooms work?", "Enter any room name to create or join it, then share the room URL or name with teammates."],
  ["Can I control who edits a board?", "Room admins can switch members between editor and viewer roles or lock the canvas in real time."],
];

export function LandingPage({ onNavigate, isLoggedIn = false, onLogout, onOpenRoom }: LandingProps) {
  const root = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [shape, setShape] = useState(0);
  const [auto, setAuto] = useState(true);
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState<number | null>(0);
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [roomSlug, setRoomSlug] = useState("");
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState("");
  useSmoothScroll(!reduced);

  const handleRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onOpenRoom) return;
    const slug = roomSlug.trim();
    if (slug.length < 3) {
      setRoomError("Room name must be at least 3 characters.");
      return;
    }
    setRoomError("");
    setRoomBusy(true);
    try {
      await onOpenRoom(slug);
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : "Failed to join or create the room.");
    } finally {
      setRoomBusy(false);
    }
  };

  useEffect(() => {
    if (!auto || reduced) return;
    const t = setInterval(() => setShape((s) => (s + 1) % SHAPES.length), 4500);
    return () => clearInterval(t);
  }, [auto, reduced]);

  useGSAP(() => {
    if (reduced) return;
    gsap.from(".sk-line > span", { yPercent: 110, rotate: 4, duration: 1.1, stagger: 0.12, ease: "expo.out" });
    gsap.fromTo(".sk-underline path", { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.2, delay: 0.8, ease: "power2.inOut" });
    gsap.to(".sk-progress", { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: true } });
    const mm = gsap.matchMedia();
    mm.add("(min-width: 900px)", () => {
      const track = root.current!.querySelector<HTMLElement>(".sk-track")!;
      const distance = () => Math.max(0, track.scrollWidth - track.parentElement!.clientWidth);
      gsap.to(track, { x: () => -distance(), ease: "none", scrollTrigger: { trigger: ".sk-flow", pin: true, scrub: 0.6, end: () => "+=" + distance(), invalidateOnRefresh: true } });
    });
  }, { scope: root, dependencies: [reduced], revertOnUpdate: true });

  return (
    <div className="sk" ref={root}>
      <div className="sk-progress" />
      <header className="sk-hero">
        <nav className="sk-nav">
          <Logo />
          <a href="#sk-board" onClick={(e) => { e.preventDefault(); document.getElementById("sk-board")?.scrollIntoView(); }}>Try the canvas</a>
          <a href="#sk-features" onClick={(e) => { e.preventDefault(); document.getElementById("sk-features")?.scrollIntoView(); }}>Features</a>
          {isLoggedIn ? (
            <>
              <button type="button" className="sk-link" onClick={onLogout}>Log out</button>
              <button type="button" className="sk-btn sk-btn-sun" onClick={() => setRoomModalOpen(true)}>My rooms</button>
            </>
          ) : (
            <>
              <button type="button" className="sk-link" onClick={() => onNavigate("signin")}>Sign in</button>
              <button type="button" className="sk-btn sk-btn-sun" onClick={() => onNavigate("signup")}>Create account</button>
            </>
          )}
        </nav>
        <InkField shape={shape} reduced={reduced} />
        <div className="sk-copy">
          <h1>
            <span className="sk-line"><span>Think in sketches.</span></span>
            <span className="sk-line"><span>Ship in systems.</span></span>
          </h1>
          <svg className="sk-underline" viewBox="0 0 400 20" aria-hidden="true"><path pathLength="1" d="M4 13C90 4 190 18 270 9s90-2 126 1" /></svg>
          <p>A hand-drawn canvas for developers. Map an architecture, prototype an idea and turn it into typed data.</p>
          <div className="sk-actions">
            {isLoggedIn ? (
              <button type="button" className="sk-btn sk-btn-sun" {...magnetic} onClick={() => setRoomModalOpen(true)}>Launch whiteboard</button>
            ) : (
              <button type="button" className="sk-btn sk-btn-sun" {...magnetic} onClick={() => onNavigate("signup")}>Start drawing free</button>
            )}
            <button type="button" className="sk-btn sk-btn-ghost" {...magnetic} onClick={() => document.getElementById("sk-board")?.scrollIntoView({ behavior: "smooth" })}>Draw without an account</button>
          </div>
        </div>
        <div className="sk-morph" role="group" aria-label="Change the 3D shape">
          {SHAPES.map((s, i) => (
            <button key={s} type="button" aria-pressed={shape === i} onClick={() => { setAuto(false); setShape(i); }}>{s}</button>
          ))}
        </div>
      </header>

      <main>
        <section id="sk-board" className="sk-section">
          <h2>Go ahead, draw on it.</h2>
          <p className="sk-lead">Freehand strokes respond to pen pressure. Shapes come out a little wobbly, on purpose.</p>
          <Playground />
        </section>

        <section className="sk-flow">
          <h2>From napkin to pull request</h2>
          <div className="sk-viewport">
            <ol className="sk-track">
              {STEPS.map((s, i) => (
                <li key={s.title} className={step === i ? "is-on" : ""} onPointerEnter={() => setStep(i)} onFocus={() => setStep(i)} tabIndex={0}>
                  <span className="sk-num">{i + 1}</span>
                  <h3>{s.title}</h3><p>{s.body}</p>
                  <pre><code>{s.code}</code></pre>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="sk-features" className="sk-section">
          <h2>Everything inside a shared room</h2>
          <p className="sk-lead">Open-access rooms with real-time RoughJS drawing, role controls, and keyboard-first speed.</p>
          <div className="sk-plans">
            {FEATURES.map((f, idx) => (
              <motion.article key={f.name} whileHover={reduced ? undefined : { y: -8, rotate: -0.6 }} className={idx === 1 ? "is-main" : ""}>
                <span className="sk-num" style={{ fontSize: "1.6rem", color: idx === 1 ? "var(--ink)" : "var(--cobalt)" }}>{f.tag}</span>
                <h3>{f.name}</h3>
                <ul>{f.items.map((x) => <li key={x}>{x}</li>)}</ul>
                <button
                  type="button"
                  className="sk-btn sk-btn-ink"
                  onClick={() => (isLoggedIn ? setRoomModalOpen(true) : onNavigate("signup"))}
                >
                  {isLoggedIn ? "Open a room" : "Try it now"}
                </button>
              </motion.article>
            ))}
          </div>
        </section>

        <section className="sk-section sk-faq">
          <h2>Questions</h2>
          {FAQ.map(([q, a], i) => (
            <div key={q}>
              <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>{q}<span>{open === i ? "−" : "+"}</span></button>
              <AnimatePresence initial={false}>
                {open === i && <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} style={{ overflow: "hidden" }}><p>{a}</p></motion.div>}
              </AnimatePresence>
            </div>
          ))}
        </section>
      </main>
      <footer className="sk-foot">
        <h2>Your next idea needs a bigger whiteboard.</h2>
        <button type="button" className="sk-btn sk-btn-sun" {...magnetic} onClick={() => (isLoggedIn ? setRoomModalOpen(true) : onNavigate("signup"))}>
          {isLoggedIn ? "Launch whiteboard" : "Create account"}
        </button>
        <Logo />
      </footer>

      {roomModalOpen && (
        <div
          className="sk-room-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRoomModalOpen(false);
          }}
        >
          <form className="sk-room-card" onSubmit={handleRoomSubmit}>
            <div className="sk-room-head">
              <h3>Open a room</h3>
              <button type="button" className="sk-link" onClick={() => setRoomModalOpen(false)}>Close</button>
            </div>
            <p>Enter an existing room name or create a new one.</p>
            <div className="sk-input">
              <label htmlFor="sk-room-slug">Room name</label>
              <div>
                <input
                  id="sk-room-slug"
                  type="text"
                  autoFocus
                  placeholder="system-architecture"
                  value={roomSlug}
                  onChange={(e) => setRoomSlug(e.target.value)}
                />
              </div>
              {roomError && <small role="alert">{roomError}</small>}
            </div>
            <div className="sk-row">
              <button type="submit" className="sk-btn sk-btn-ink sk-wide" disabled={roomBusy}>
                {roomBusy ? "Opening…" : "Enter room"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
