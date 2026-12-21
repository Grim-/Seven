---
title: Extending Seven with Nodes & Recipes
section: Add-ons & Extending Seven
order: 67
summary: Add your own nodes and ready-made graphs (recipes) to the Map Generator, VFX Studio and Storyboards — where the files go, how they load, and what happens when one is broken.
tags: [extensions, nodes, recipes, graphs, map generator, vfx, storyboards, extending]
---

Seven's node editors (the **Map Generator**, **VFX Studio**, and **Storyboards & Logic Boards**) are built from the same pieces anyone can add to:

- **Nodes:** a new box you can drop on the canvas, with its own inputs, outputs and settings.
- **Recipes:** a ready-made graph that shows up in the editor's **Recipes** list as a starting point.

You don't need to write code yourself. Each editor's guide has a **prompt to copy** into any coding agent. That prompt already lists every node, type and recipe **your** Seven has right now, built-in and from extensions you've added, so the agent works with exactly what you have.

- [Map Generator: Nodes & Recipes](guide:24-extend-map-generator)
- [VFX Studio: Nodes, Behaviours & Recipes](guide:25-extend-vfx-studio)
- [Storyboard & Logic Board Nodes](guide:26-extend-storyboard-nodes)

## Where Extensions Live

Each extension is one folder inside your Seven folder's `extensions` folder (by default `C:\Users\YOUR_USER\.seven\extensions\`). The folder holds an `extension.json` and the script files it lists:

```text
extensions/
  my-nodes/
    extension.json
    nodes.mjs
```

```json
{
  "id": "my-nodes",
  "name": "My Nodes",
  "version": "1.0.0",
  "description": "What these add",
  "contributes": { "mapGenerators": ["nodes.mjs"] }
}
```

`contributes` says which editor each file is for: `mapGenerators`, `vfx`, `nodes` (custom Storyboard/Logic nodes), `storyRecipes` (`.storyrecipe` files), or `logicRecipes` (`.logicrecipe` files). Script files export `activate(sdk)` and Seven passes everything via `sdk`; `.storyrecipe` and `.logicrecipe` files are plain text DSLs registered automatically into their respective galleries.

Seven reads extensions when it **starts**. After adding or changing one, restart Seven.

An add-on (tool module) can carry the same files: list them under `editorExtensions` in its `module.json`, and they switch on and off with the add-on.

## When Something Is Broken

Extensions written by you or an agent will have bugs sometimes. Seven keeps them contained:

- **A file that won't load** (a typo, a missing function) is skipped. Its error shows in **Problems**, and every other extension still loads.
- **A node that fails while the graph runs** shows the error on that node in red, and in the editor's **Problems** slate. The rest of the graph still runs.
- **A Storyboard or Logic Board node that fails while the board runs** is reported in Problems, counts as a failed step, and the board carries on out of its next output.
- **A node or control that fails to draw** shows as an error box in its place; the editor keeps working.
- **A VFX behaviour, spawn shape, motion or layer that fails while playing** stops that one layer. The error is reported once, and every other effect keeps playing.
- **A node an extension no longer provides** stays in saved Map Generator and VFX graphs: it shows as missing, with its wires kept, until you put it back or remove it.

If a node misbehaves, open **Problems**, read its message, and paste it to your agent along with the file.
