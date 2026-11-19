# DraftBoard UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deliver a cohesive, responsive ink-and-drafting UI across DraftBoard while preserving behavior.

**Spec:** `docs/superpowers/specs/2026-11-20-draftboard-ui-redesign-design.md`

## Tasks

1. Create shared dark ink tokens, focus states, and reduced-motion defaults in `app/globals.css` and `app/layout.tsx`.
2. Make `app/page.tsx` and `components/AuthPage.tsx` responsive, product-led, and visually consistent without changing handlers.
3. Normalize control and panel chrome in `IconButton.tsx`, `Canvas.tsx`, `CollaborationPanel.tsx`, `CommandPalette.tsx`, `RoomCanvas.tsx`, and `AnimatedSplash.tsx` without changing callbacks or canvas logic.
4. Verify with frontend lint and production build.
