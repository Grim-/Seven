---
title: "Launch Chat: Handing Off to an AI"
kind: guide
section: Storyboards
order: 58
summary: How to decide where the player lands after a storyboard — picking the agent, swapping characters, steering the prompt, or letting the caller decide.
tags: [storyboards, launch-chat, chat-handoff, llm, agents, characters, prompt, return-directive]
---

Most apps treat visual scenes and AI chats as two separate worlds. In Seven, **Launch Chat (`GO`)** is the bridge between them — it's how you tell Seven *"the scripted intro is over, now hand the reins to an LLM with this exact setup."*

## Rule #1: You Don't Have to Use It

If you **leave Launch Chat out** of your storyboard, the board simply finishes and returns to wherever it was launched from (the current Chat or Play View) without changing agents, characters, or sessions.

Only drop a **Launch Chat** node at the end when **you**, the author, want to control where the player goes next.

## What Launch Chat Controls

### 1. Where You Land & Session
- **Destination:** Pick **Current Chat**, **Default Chat**, **Tabletop Chat**, **Cinema Chat**, or **Play View** (to jump straight into a live World).
- **New Chat vs. Same Chat:** Choose whether to open a **brand-new chat** (great for standalone intros and scenarios) or stay inside **the chat this board ran in**.

### 2. Which Agent & What Instructions They Get
- **Agent:** Pick a specific Agent to run the chat, or leave it on the active agent.
- **Agent Prompt Override (`Append` / `Prepend` / `Replace`):**
  - **Append** adds your instructions onto the end of the agent's normal system prompt (safest default).
  - **Prepend** puts your rules first so they take priority.
  - **Replace** completely swaps out the agent's system prompt for this session — use this when your storyboard sets up a very specific scenario and you don't want the agent's usual persona getting in the way.
- **Return Directive:** Your director's note to the AI explaining what just happened in the storyboard and how to play the scene. Supports `{{variables}}` and `@links`.

### 3. Setting, Keeping, or Clearing Characters
Under **Characters**, you control both sides of the table independently:

- **Agent Character** — who the AI is playing in this chat.
- **User Character** — who the player is playing in this chat.

For each one, you can:
- **Keep** whatever is already set,
- **Pick a specific Character Sheet**,
- **Clear / Unset** it (handy if your scenario is a raw narrator or non-character assistant and you don't want an old sheet hanging around), or
- **Plug in a `{{variable}}`** from earlier in the board — like `{{date}}` from a [Character Picker](guide:18-storyboard-scenes-and-choices) or `{{created_sheet}}` from a [Live Agent Turn](guide:21-storyboard-live-agent-turns).

### 4. First Message (On Arrival)
Decide what happens the instant the chat opens:

- **Send it:** Fires your opening message automatically so the AI starts replying right away.
- **Leave it as a draft:** Drops the message into the player's input box so they can tweak it before hitting send.
- **Just open:** Opens the configured chat cleanly and waits for the player to type first.

### 5. Chronicle, Settings & Backdrop
- **Include Chronicle:** Passes a summary of the scenes, choices, and notes from the storyboard into the chat so the AI remembers everything the player just experienced.
- **Chat Settings & Background:** Optionally set **DM Mode**, **Reasoning Style**, **Permissions**, **Incognito**, and a destination **Chat Background / Slideshow / Gradient** + audio so the chat matches the mood of your intro.

**Next:** Want the AI to *do work inside the storyboard* before you even reach Launch Chat? Read [Using an AI Mid-Storyboard](guide:21-storyboard-live-agent-turns).
