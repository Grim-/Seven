---
title: Place Stages & World Pulse
kind: guide
section: Storyboards
order: 60
summary: Author a Place's visual stage once and reuse it across Storyboards, Play View, and Chat — and understand how World Pulse keeps agents caught up without bloating context.
tags: [worlds, places, stage, world-pulse, beats, standalone-chat, scene-dressing, storyboards]
---

You shouldn't have to rebuild the same tavern three times — once for a cozy rest storyboard, once for a bar-fight storyboard, and once for Play View or Chat. In Seven, a **World Place** *is* the canonical Scene, and **World Pulse** is the shared heartbeat that keeps agents aware of what happened there.

## 1. Author a Place Stage Once, Use It Everywhere

Open any Place in **Data → Worlds → [Your World] → Editor → Places** and expand **Place Stage**:

- **Backdrop & Camera:** Pick or generate the Place's artwork and set its default camera framing or drift.
- **Visual FX & Audio:** Layer hearth embers, rain, lighting, music, and ambience right on the Place.
- **Interactive Props:** Drop clickable props directly on the stage (a lever behind the bar, a bounty board, hidden clues).

Once saved on the Place, you can reuse it everywhere without copy-pasting:
- **Storyboards:** On any stage node, open **Stage & FX → Stage Source** and choose **From Place (`@place`)**. The node inherits the Place's full stage, and any lighting, combat music, or extra props you add on that node layer cleanly on top as overrides.
- **Play View:** Entering that Place automatically renders its backdrop, camera, VFX, audio, and props.
- **Chat:** Pick the Place in **Background → Place Stage**, or ask an agent *"take us to `@world:.../place/...`"* (the agent can call `set_chat_stage`).

## 2. Standalone Chat (Scene Dressing) vs. Live World

Not every chat is a live RPG campaign — sometimes you just want a cozy chat in the tavern without worrying about world rules or accidentally changing your save.

- **Standalone Chat (no active World Save):** Loading a Place Stage is pure **scene dressing**. World gates (like the tavern being closed during a raid) are ignored, and nothing writes to your World Save or World Pulse. Clickable props still work locally — same visuals, SFX, and toggle states — while any world/game mutations quietly do nothing.
- **Live World / DM Chat:** The Place is real. World state applies, mutations persist to your save, and interactions pulse onto the **World Pulse**.

## 3. World Pulse & Beats (Keeping Agents Caught Up)

When things happen outside the chat box — you click a hidden lever on the stage, fight a wolf in Play View, trigger a Storyboard mutation, or a World Event resolves — Seven records a **Beat** on that save's **World Pulse**.

- **Lean by default, rich on demand:** Each Beat stores full details on disk, plus *both* who acted in-fiction and who metatextually triggered it (`user`, `you (as Kraz)`, `another agent`, `storyboard`, or `world`). Right before an agent replies, Seven hands it only a tiny 1-line digest of relevant unread Beats (without invalidating prompt/KV caching). If the agent wants full details, it pulls them on demand with `world_pulse`.
- **100% Inspectable & Editable:** You can see the active World Pulse cursor and customize every line of the digest template (scope, max beats, line format, and standalone scene-dressing cue) in **World → Opening → World Pulse & Place Stage** or directly from the **Context Inspector (`Edit Templates`)**.
