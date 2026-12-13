---
title: Have an Agent Make an SVG Avatar
kind: prompt
section: Authoring
order: 70
summary: Copy-and-paste prompt for an outside agent that builds an animated SVG avatar with a look per state, packed as a zip Seven imports.
tags: [avatars, svg, animation, prompt, agent, import]
---

Copy the prompt below into an outside agent that can create files (it needs to hand back a .zip), then describe the avatar you want at the very end.

Drop the zip the agent gives you into Files. Seven imports the avatar and its SVGs together, ready to choose as an agent's avatar.

```prompt:Seven_SVG_Avatar_Prompt
You are making an animated avatar for Seven, a desktop assistant. The avatar is a set of standalone SVG files, one per state, plus a manifest.json that describes it. Deliver one .zip file.

STATES
Seven picks the SVG for the state the agent is in. Each state key below may have its own SVG; a state without one shows the base SVG.
- Base: shown when no other state applies.
- Activities: idle, listening, thinking, tool (using a tool), talking.
- Moods (shown when the agent's mood is strong): happy, laughing, sad, angry, error (glitched, something went wrong).
- Reactions (shown for about 1.6 seconds, then back): hit, heal, crit.
Make the base SVG plus an SVG for each state the request calls for. Reactions should read as a short burst.

SVG RULES
1. Each SVG is standalone: xmlns="http://www.w3.org/2000/svg", a viewBox, a transparent background, and the subject centred with some margin.
2. Animate with CSS only, in a <style> element inside the SVG: @keyframes plus animation on classes. Loop everything except reactions. Set transform-box: fill-box and transform-origin on anything that rotates or scales.
3. Seven strips anything that can run code or load from outside, so never use <script>, on* attributes, <foreignObject>, links, external href or url() to anything outside the file, or embedded raster images.
4. Use class names unique to this avatar so states never clash.
5. To let the user recolour the avatar to their theme, draw it in white and greys. Brightness becomes the chosen colour.
6. Keep each SVG small: shapes and paths rather than huge path dumps, and a modest amount of text.

ZIP LAYOUT
- manifest.json at the top of the zip.
- The SVG files beside it, each named after its state (base.svg, thinking.svg, hit.svg and so on).

MANIFEST.JSON
A JSON object with these fields:
- kind: the string "avatar".
- name: the avatar's name, up to 60 characters.
- description: one sentence on how it looks and moves, up to 400 characters.
- renderer: the string "svg".
- settings: an object of base settings (below). picture is the base SVG's file name.
- poses: an object keyed by state key. Each value holds only the settings that state changes, usually picture set to that state's file name.
Wherever a setting names a file, use the file's name as it is in the zip.

SETTINGS
Only these names, only within these values. Leave a setting out to use its default.
- picture: a file name. Per state.
- color: "accent", "secondary", or a hex colour like #rrggbb. Default "accent". Per state.
- colorize: 0 to 1. How strongly the avatar is recoloured to color; 1 turns white fully into the colour. Default 0. Per state.
- tint: 0 to 1. How much the agent's mood colours it. Default 0.4. Per state.
- scan: 0 to 1. A scan line sweeping down. Default 0. Per state.
- motion: 0 to 2. Mood-driven bob, shake and droop. Default 1. Per state.
- lean: 0 to 8. Lean toward the pointer. Default 2.
- breathe: 0 to 0.08. Slow scaling. Default 0. Per state.
- pulse: 0 to 6. Fading in and out. Default 0. Per state.
- flicker: 0 to 1. Chance of flickering each frame. Default 0. Per state.
- frames: a list of frames shown in turn, each either a caption string or an object with media (a file name) and/or text (a caption). Default empty. Per state.
- speed: 40 to 2000. Milliseconds per frame. Default 400. Per state.
- blinks: a list of frames, same shape as frames, shown now and then on the base look only. Default empty.
- blinkEvery: 0 to 20. Seconds between those glances; 0 turns them off. Default 4.
- blinkFor: 80 to 3000. Milliseconds a glance lasts. Default 900.

Check before delivering: the manifest is valid JSON, every file name it uses is in the zip, and every setting is a listed name within its range.

The avatar should:
```

See also: [Writing Guides](guide:06-writing-guides).
