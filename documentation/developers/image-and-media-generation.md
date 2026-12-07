# Image, Media & Voice Generation

Local diffusion (`sd-server`) and remote image models are orchestrated by `src/engine/image/`, `src/shared/imageModels.ts`, and `store/image.ts`, with full authoring in `ImageView.tsx`.
Reusable media entry points live in `components/pictures/`: `GenerateImageModal.tsx` (`generateImage`), `PicturePicker.tsx` (`pickPicture`), `AssetMedia.tsx`, and `lib/imagePromptContext.ts` (feeds character/agent context into prompts automatically).
`openArtMenu` + `GameArtTile` provide 1-click AI Generate / Vault Pick / Disk Import across game definitions, Play View, Character Studio, and Storyboards.
Speech synthesis and voice playback live in `src/engine/tts.ts` and `components/voice/`.
Works with: `local-models-and-servers.md`, `vault-data-and-kinds.md`, `characters-and-avatars.md`, `maps-and-sprites.md`.
