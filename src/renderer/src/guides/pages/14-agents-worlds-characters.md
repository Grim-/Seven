---
title: Agents, Worlds & Characters
section: Chat & Agents
order: 35
summary: How an agent, a world and a character sheet fit together, what assigning each one changes, and which to reach for.
tags: [agents, worlds, characters, sheets, assigning, play, roster]
---

Three separate things meet in a chat, and each is assigned on its own:

- An **agent** is who is answering: a persona, a model, sampling, tools.
- A **character sheet** is who the agent is playing: a name, a portrait, stats, moods, a mind of its own.
- A **world** is where the talk happens: places, maps, factions, flags, NPCs, time.

An agent with no character and no world is a plain assistant. Add a character and it speaks as someone. Add a world and that someone is somewhere, with the world's state in reach.

## Assigning a character to an agent

Open [Agents](seven-view:agents), pick an agent, and use the **Character Roster** section (right under **Identity**) to assign one or more characters. The same roster picker also appears on the agent's card in Chat, floating Slates, and Stage views — so you can assign or swap characters without leaving what you were doing.

- The **first** character in the roster is the agent's primary: who it speaks as by default. Click the **up arrow** on any other character in the roster to promote it to primary.
- More than one is a roster, not a conflict: the agent can switch between them in a scene, and the **Character** picker in chat settings chooses who is in character for this chat.
- Removing a character from the roster leaves the sheet untouched. The sheet belongs to your library, not to the agent.

What the agent gains from an assigned character: its name and portrait on every message, its sheet fields for the model to read, its moods for the Stage, and its **mind** — the memories recorded against that character rather than against the agent.

## Assigning a character to yourself

A world save holds a **player** character. That is you, not the agent. Set it when you start playing a world, or from the party screen. It decides whose stats a skill check rolls, who the party follows, and who storyboards mean by `@player`.

## Assigning a world

A chat is bound to a world through its scene (**Scene** in chat settings), which also sets where you are. Once bound:

- The agent's world tools read and change that world: places, NPCs, factions, flags, time.
- Storyboards and Logic Boards started from the chat run against that world's save.
- The Timeline records what happened against the world, not just the chat.

[Play](seven-view:play) view is the other way in: it opens a world's save directly, and its DM chat is a chat bound to that world with the save's player character attached.

## Which to reach for

| You want | Assign |
|---|---|
| A voice and a face, nothing else | A character on the agent |
| An assistant that can change a world | A world on the chat |
| A game where rolls and stats matter | A world on the chat, a player on the save, a character on the agent |
| Several characters played by one agent | More than one character in the roster |
| Separate memories per character | A character on the agent; minds follow the sheet |

## Things worth knowing

- **Characters are shared.** The same sheet can be an agent's character, your player character, and a world's NPC at once. It is one entry; everything points at it.
- **A sheet in a world save is held by that save.** Taking a character out of a save returns it to the library with what it carried.
- **Deleting a sheet is safe.** A world that still lists it lets go of it when the save is next touched, and deleting the world works either way.
- **An incognito chat still uses all of this.** The agent keeps its character, its mind and its world; only the record of the chat is not written down.

## Related Guides

- [Using the UI, Character Sheets & Linking](guide:16-ui-linking-and-shortcuts)
- [Storyboards & Logic Boards](guide:17-storyboards-and-logic-boards)
- [Creating Characters](guide:07-creating-characters)
