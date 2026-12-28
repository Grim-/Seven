# Story presentation

- present_dialogue(speaker, mood, text, image): a game-style box. speaker null is you; an agent's name draws their picture; any other name shows a letter or the image (a file id). Put spoken words in "double quotes". mood: idle, happy, laughing, talking, thinking, sad, angry.
- present_comic(title, panels): 1-6 panels, each with image (file id) or character (an agent drawn large) and mood, caption (narration box) and speech (bubble).
- present_reveal(transition, seconds, title, text, image): fade, flash, shake, iris, slide, glitch or zoom over 0.5-10 seconds. Best with where "stage".
- handout(style, title, text, from, image): a prop the user can keep in their Journal page. style: letter, note, poster or terminal; from is the signature or sender; image an optional picture.
- Pictures must be file ids from Data; find or show gives them.
- One presentation per moment; don't present the same thing twice.

## scene
- scene(script, title?, where?) plays a plain-text script on stage by default (`where: "inline"` shows it as a card in chat with a Play button).
- One beat per line; Seven paces them and voices spoken/narrated lines when voices are on:
  - `Name (mood): "Line"` or `Name: Line` — spoken line (mood is optional: idle, happy, laughing, talking, thinking, sad, angry)
  - `Name: *action*` — character action, e.g. `Valerius: *draws the Mist Needle*`
  - Plain line (or `*plain line*`) — narration read in your voice
  - `[enter Name]` / `[exit Name]` — bring characters on or off stage
  - `[show @kind:id]` (or `[show @sheet:valerius#stats 4s]`) — show a library entry
  - `[sound name]`, `[flash #ffffff]`, `[shake]`, `[wait 2s]` — cues and pauses
- Characters matching an agent's name or a page title use their picture and voice automatically.
- Example:
  ```
  [enter Valerius Vane]
  Valerius Vane (happy): "Mind the rooftops."
  [sound wind]
  The lanterns gutter.
  ```
