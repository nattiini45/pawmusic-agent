import { readFileSync } from "node:fs";

type ExtensionApi = {
  on(event: "before_provider_request", handler: (event: { payload: unknown }) => unknown): void;
};

export interface AudioExtensionItem {
  audioPath?: string | undefined;
  mimeType?: string;
  audioData?: string;
}

export interface AudioExtensionInput extends AudioExtensionItem {
  items?: AudioExtensionItem[];
}

export function createAudioExtension(input: AudioExtensionInput) {
  const sourceItems = input.items ?? (input.audioPath || input.audioData ? [input] : []);
  const items = sourceItems.map((item) => {
    const audioPath = item.audioPath;
    const mimeType = item.mimeType ?? "audio/wav";
    const audio = item.audioData ?? (audioPath ? readFileSync(audioPath).toString("base64") : "");
    return { mimeType, audio };
  });

  return (pi: ExtensionApi): void => {
    pi.on("before_provider_request", (event) => {
      if (items.length === 0) return;
      const payload = event.payload as
        | { messages?: Array<{ role?: string; content?: unknown }> }
        | undefined;
      if (!payload || !Array.isArray(payload.messages)) return;
      const user = [...payload.messages].reverse().find((message) => message.role === "user");
      if (!user) return;
      const text = Array.isArray(user.content)
        ? user.content
            .filter((part): part is { type?: string; text?: string } => typeof part === "object" && part !== null)
            .map((part) => (part.type === "text" && typeof part.text === "string" ? part.text : ""))
            .filter(Boolean)
            .join("\n")
        : typeof user.content === "string"
          ? user.content
          : "";
      user.content = [
        { type: "text", text },
        ...items.map((item) => ({
          type: "input_audio",
          input_audio: { data: `data:${item.mimeType};base64,${item.audio}` },
        })),
      ];
      return payload;
    });
  };
}

export default function (pi: ExtensionApi): void {
  const files = process.env.PAWMUSIC_AUDIO_FILES;
  if (files) {
    const items = JSON.parse(files) as AudioExtensionItem[];
    createAudioExtension({ items })(pi);
    return;
  }
  createAudioExtension({
    audioPath: process.env.PAWMUSIC_AUDIO_FILE,
    mimeType: process.env.PAWMUSIC_AUDIO_MIME ?? "audio/wav",
  })(pi);
}
