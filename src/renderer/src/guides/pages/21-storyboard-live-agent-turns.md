---
title: Using an AI Mid-Storyboard (Live Agent Turns)
kind: guide
section: Storyboards
order: 59
summary: How to run an AI agent right inside a storyboard — like building a custom character sheet with an agent and immediately assigning it to the chat.
tags: [storyboards, live-agent-turn, model-gate, character-creator, llm, sheets, workflow]
---

[Launch Chat](guide:20-storyboard-launch-chat) is for *ending* a storyboard and handing off to a chat.

**Live Agent Turn (`AGENT`)** is for when you want an AI to **step in mid-storyboard**, generate prose or use a tool (like creating a real Character Sheet), hand the result back to your board as a variable, and then **keep moving to the next node**.

## Put a Model Spool-Up Gate First

If your storyboard uses a local model, drop a **Model Spool-Up Gate (`MODEL`)** right before your first **Live Agent Turn**.

- If the model is already loaded, the gate skips straight past automatically.
- If it isn't loaded yet, the player sees a clean loading screen while Seven spools it up, instead of hitting an error mid-scene.

## How Live Agent Turn Works

Inside the **Live Agent Turn** inspector:
1. Pick which **Agent** runs this step.
2. Write **Prompt Sent To Agent** — you can drop in `{{variables}}` from earlier choices or questions, plus `@links` to worlds, rules, or sheets.
3. Check the two output boxes:
   - **Reply Output Var** (default `agent_reply`) — stores what the AI wrote so you can display it in a later scene or pass it into Launch Chat.
   - **Sheet Output Var** (default `created_sheet`) — if the agent creates or edits a Character Sheet during its turn (via `sheet_write`), Seven automatically captures that new sheet here!

> **Tip:** If the agent needs to use a tool (like creating a Character Sheet) and asks for permission, you can approve it right from the notification area without leaving the storyboard.

## Example: AI Character Creator → Auto-Assign to Chat

Want the player to pitch a character idea in one sentence, have an agent build a full Character Sheet for them, show off the finished character, and drop straight into roleplay *wearing* that new sheet?

```mermaid
flowchart LR
  A["Question / Input\nSave to: concept"] --> B["Model Spool-Up Gate\nEnsure agent model is ready"]
  B --> C["Live Agent Turn\nBuild sheet from {{concept}}\nSheet Output Var: created_sheet"]
  C --> D["Character Splash Card\nShow {{created_sheet}}"]
  D --> E["Launch Chat\nUser Character = {{created_sheet}}\nOn Arrival: Send it"]
```

1. **Question / Input (`ASK`):** Ask *"Who do you want to play?"* and store the answer in `concept`.
2. **Model Spool-Up Gate (`MODEL`):** Make sure the agent's model is loaded.
3. **Live Agent Turn (`AGENT`):** Prompt the agent: *"Create a complete Character Sheet for the player based on: {{concept}}. Keep it punchy and grounded in the setting."* Leave **Sheet Output Var** as `created_sheet`.
4. **Character Splash Card (`SPLASH`):** Show the player their freshly forged character on stage.
5. **Launch Chat (`GO`):**
   - Set **User Character** → **Variable** → `{{created_sheet}}` (or set **Agent Character** → `{{created_sheet}}` if the player just designed their AI companion!).
   - Write your **Return Directive** and hit **Send it** to kick off the story immediately.

Once you see that loop — **Ask / Pick → Variable → Live Agent Turn (optional) → Launch Chat** — you can build almost any interactive AI experience in Seven.
