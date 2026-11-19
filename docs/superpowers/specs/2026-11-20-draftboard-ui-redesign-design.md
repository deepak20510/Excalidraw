# DraftBoard UI Redesign

## Intent

Make DraftBoard a precise, tactile collaborative drafting surface while retaining every current route, API, WebSocket flow, canvas behavior, and editor interaction.

## Goals

- Establish a shared dark ink visual system with drafting blue as the only product accent.
- Keep the canvas as the product’s visual centerpiece.
- Improve consistency, accessibility, and responsiveness across public, authentication, and editor UI.
- Remove gradients, glows, decorative blobs, excessive pills, and non-semantic looping motion.

## Constraints

- Do not change backend contracts, authentication behavior, routes, socket events, persistence, or drawing logic.
- Use existing Next.js, Tailwind, TypeScript, and Lucide dependencies.
- Support keyboard focus and reduced motion.

## Direction

- Product: real-time collaborative whiteboarding for sketching ideas and diagrams.
- Character: precise, tactile, quietly technical.
- World: ink, paper, and drafting tools.
- Moments: the real canvas and tools carry richness; drafting blue marks selection and primary action.
- Signature: a subtle hand-drawn connection mark, reserved for identity and active canvas context.
