# Local AI, Models, Hardware & Image Gen

> *(NYD — move to `documentation/tour/` when ready; relative paths below are already set for `documentation/tour/`.)*

What goes here:
- Built-in **Helper Installers** for `llama-server` and `sd-server`, Hugging Face model downloads, local model folders, and connecting remote APIs (Claude, Gemini, OpenAI-compatible, etc.).
- One-click GPU **Optimization Packs** (MoE experts in RAM, Q8 KV cache, vision adapter in RAM), **Hardware & Speed** benchmarking, and inline **Image Generation** directly from character sheets and cards.

## Where the Code Lives

| Part | Path |
| :--- | :--- |
| Models, helper installers & local image gen | [`src/engine/model/`](../../src/engine/model/) · [`src/engine/install/`](../../src/engine/install/) · [`src/engine/image/`](../../src/engine/image/) |
| Hardware Optimization Packs | [`packs/`](../../packs/) · [`src/engine/packs/`](../../src/engine/packs/) |
| Models, Hardware & Image views | [`src/renderer/src/views/ModelsView.tsx`](../../src/renderer/src/views/ModelsView.tsx) · [`src/renderer/src/views/HardwareView.tsx`](../../src/renderer/src/views/HardwareView.tsx) · [`src/renderer/src/views/ImageView.tsx`](../../src/renderer/src/views/ImageView.tsx) |
