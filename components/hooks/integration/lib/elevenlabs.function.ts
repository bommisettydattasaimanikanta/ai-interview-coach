import { createServerFn } from "@tanstack/react-start";

/**
 * Returns a single-use realtime Scribe token (15-min TTL).
 * The browser uses this token to open a WebSocket directly to ElevenLabs
 * for live speech-to-text. The API key never leaves the server.
 */
export const getScribeToken = createServerFn({ method: "POST" }).handler(async () => {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY is not configured");
  }

  const res = await fetch(
    "https://api.elevenlabs.io/v1/single-use-token/realtime_scribe",
    {
      method: "POST",
      headers: { "xi-api-key": apiKey },
    },
  );

  if (!res.ok) {
    const text = await res.text();
    console.error("[scribe-token] failed", res.status, text);
    throw new Error(`Failed to get Scribe token: ${res.status}`);
  }

  const data = (await res.json()) as { token: string };
  return { token: data.token };
});
