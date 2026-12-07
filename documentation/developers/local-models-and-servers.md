# Local Models & Servers

Seven is designed to run local LLMs and image models out of the box alongside optional remote API providers (`src/shared/remote.ts`, `remoteModels.ts`).
`src/engine/model/` manages local GGUF model folders, `llama-server` process lifecycle, parameters (`src/shared/modelArgs.ts`, `modelParams.ts`), and speed benchmarks (`src/engine/bench/`).
`src/engine/image/` manages local `sd-server` diffusion pipelines (checkpoints, VAEs, LoRAs, CLIP/T5 encoders) while `src/engine/probe/` and `src/engine/install/` inspect GPU hardware and install helper binaries.
Renderer controls live in `ModelsView.tsx`, `ServerView.tsx`, `HardwareView.tsx`, `SpeedView.tsx`, and `store/models.ts`.
Works with: `agents-and-tools.md`, `image-and-media-generation.md`, `chat-and-sessions.md`.
