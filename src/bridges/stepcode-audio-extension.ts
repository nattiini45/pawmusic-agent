import { readFileSync } from "node:fs";

type ExtensionApi = {
  on(event: "before_provider_request", handler: (event: { payload: unknown }) => unknown): void;
};

export interface AudioExtensionInput {
  audioPath?: string | undefined;
  mimeType?: string;
  audioData?: string;
}

export function createAudioExtension(input: AudioExtensionInput) {
  const audioPath = input.audioPath;
  const mimeType = input.mimeType ?? "audio/wav";
  const audio = input.audioData ?? (audioPath ? readFileSync(audioPath).toString("base64") : "");

  return (pi: ExtensionApi): void => {
    pi.on("before_provider_request", (event) => {
      if (!audioPath && !input.audioData) return;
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
        { type: "input_audio", input_audio: { data: `data:${mimeType};base64,${audio}` } },
      ];
      return payload;
    });
  };
}

export default function (pi: ExtensionApi): void {
  createAudioExtension({
    audioPath: process.env.PAWMUSIC_AUDIO_FILE,
    mimeType: process.env.PAWMUSIC_AUDIO_MIME ?? "audio/wav",
  })(pi);
}
