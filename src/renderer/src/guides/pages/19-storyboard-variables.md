---
title: Storyboard Variables (Remembering What the Player Picked)
kind: guide
section: Storyboards
order: 57
summary: How {{variables}} carry choices, picked characters, and AI outputs through your storyboard — with a complete Date Selector walkthrough.
tags: [storyboards, variables, date-selector, character-picker, vars, workflow]
---

If you want your storyboard to *remember* what the player typed, clicked, or picked — and then **actually do something with it** later — you use **variables**.

Think of a variable as a labeled sticky note that travels with the player from the start of the board to the end.

## Where Variables Come From

You don't write code to create them — nodes fill them in for you:

| Node | What it saves |
| --- | --- |
| **Character Picker (`PICK`)** set to **Variable** | Saves the picked character into `{{var}}`, plus `{{var}}.name` (their display name) and `{{var}}.sheet` (their sheet link). |
| **Character Sheet Walkthrough (`FORGE`)** set to **Variable** | Same — saves the brand-new sheet into `{{var}}`, `{{var}}.name`, and `{{var}}.sheet`. |
| **Pick Gallery (`PICK`)** | Saves the picked card into your chosen variable (default `{{selected}}`). |
| **Question / Input (`ASK`)** | Saves whatever the player typed or clicked into your chosen variable (default `{{answer}}`). |
| **Live Agent Turn (`AGENT`)** | Saves the AI's reply into **Reply Output Var** (`{{agent_reply}}`) and any newly created sheet into **Sheet Output Var** (`{{created_sheet}}`). |
| **Set Variables (`VAR`)** | Lets you set flags (`met_rival = true`) or add/subtract counters (`affection + 1`) manually. |

## How to Use a Variable Anywhere

In almost any text box on a storyboard — dialogue lines, Story Scrolls, Live Agent Turn prompts, or Launch Chat instructions — just type **`{{`** and pick the variable from the popup list.

- `{{date}}.name` turns into the character's name (e.g. *Lyra*).
- `{{vibe}}` turns into whatever the player typed or picked (e.g. *Rainy rooftop cafe*).

## Example: Building a Date Selector

Say you want a quick intro where the player picks who they're going on a date with, picks the location, gets a short VN intro, and then drops straight into a Chat with that exact character playing the agent.

```mermaid
flowchart LR
  A["Character Picker\nAssign to Variable: date"] --> B["Pick Gallery\nSave to: spot"]
  B --> C["Visual Novel Scene\nIntro referencing {{date}}.name & {{spot}}"]
  C --> D["Launch Chat\nAgent Character = {{date}}\nReturn Directive mentions {{spot}}"]
```

1. **Character Picker (`PICK`):**
   - Filter by your `#date` tag (or hand-pick the characters you want in the lineup).
   - Set **Assign Selected Character To** → **Variable**, and name it `date`.
2. **Pick Gallery (`PICK`):**
   - Add 3–4 illustrated location cards (e.g. *Night Market*, *Rooftop Cafe*, *Arcade*) and save the pick into `spot`.
3. **Visual Novel Scene (`VN`):**
   - Write a short 2-line setup using `{{date}}.name` and `{{spot}}`.
4. **Launch Chat (`GO`):**
   - Under **Characters → Agent Character**, pick **Variable** and enter `{{date}}`.
   - In **Return Directive**, write something like: *"You are on a first date with the user at {{spot}}. Stay in character and open the scene."*
   - Set **On Arrival** to **Send it** so the AI immediately greets the player in character!

That's it — zero coding, and the same board works for every character you ever tag `#date`.

**Next:** See everything **Launch Chat** can control in [Launch Chat: Handing Off to an AI](guide:20-storyboard-launch-chat).
