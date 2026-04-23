const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

export async function callAITool<T>(opts: {
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  tool: { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };
  model?: string;
}): Promise<T> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured");

  const systemMsg = opts.messages.find(m => m.role === "system")?.content || "";
  const userMsg = opts.messages.find(m => m.role === "user")?.content || "";

  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: systemMsg + "\n\nRespond ONLY with valid JSON. No markdown, no explanation, no text before or after the JSON." },
        { role: "user", content: userMsg }
      ],
      temperature: 0.7
    })
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Groq error (${res.status}): ${text}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || "";
  const clean = text.replace(/```json|```/g, "").trim();
  const jsonStart = clean.indexOf("{");
  const jsonEnd = clean.lastIndexOf("}");
  return JSON.parse(clean.slice(jsonStart, jsonEnd + 1)) as T;
}