/**
 * Server functions powering the AI Interview Coach.
 *
 * 1. analyzeResume: takes the uploaded file, extracts plain text,
 *    asks Lovable AI to detect role + skills + a 7-question mix.
 * 2. evaluateInterview: takes the Q&A and asks Lovable AI for scores
 *    (overall, communication, confidence) + feedback + courses.
 *
 * Both functions return a typed JSON object via tool-calling, so the
 * UI can trust the shape.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { callAITool } from "./ai.server";

// ---------- Helpers ----------

async function extractTextFromFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());

  if (name.endsWith(".pdf")) {
    // unpdf works in serverless / edge runtimes (no native deps)
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(buf);
    const { text } = await extractText(pdf, { mergePages: true });
    return Array.isArray(text) ? text.join("\n") : text;
  }

  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer: Buffer.from(buf) });
    return result.value;
  }

  if (name.endsWith(".txt")) {
    return new TextDecoder().decode(buf);
  }

  throw new Error("Unsupported file type. Please upload a PDF, DOCX, or TXT.");
}

// ---------- 1. Analyze resume ----------

const analyzeInput = z.object({
  fileName: z.string().min(1).max(255),
  // base64 (without data: prefix) — sent from the browser after reading the file
  fileBase64: z.string().min(1),
});

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const analyzeResume = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => analyzeInput.parse(raw))
  .handler(async ({ data }) => {
    // Reconstruct the file on the server
    const bytes = base64ToBytes(data.fileBase64);
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const blob = new Blob([ab]);
    const file = new File([blob], data.fileName);

    const rawText = await extractTextFromFile(file);
    // Trim to a reasonable size — resumes are short anyway
    const resumeText = rawText.slice(0, 12000).trim();

    if (resumeText.length < 30) {
      throw new Error("Could not read enough text from this file. Try a different resume.");
    }

    const analysis = await callAITool<{
      role: string;
      skills: string[];
      summary: string;
      questions: { id: string; category: "coding" | "general" | "analytical"; text: string }[];
    }>({
      messages: [
        {
          role: "system",
          content:
            "You are an expert technical recruiter and interview coach. " +
            "Read the candidate's resume and prepare a tailored interview. " +
            "Be encouraging, specific, and realistic.",
        },
        {
          role: "user",
          content:
            `Here is the resume text:\n\n"""${resumeText}"""\n\n` +
            "Detect the single best-fit role, list 5-10 key skills you see, " +
            "write a 1-2 sentence friendly summary of why this role fits, " +
            "and create exactly 7 interview questions: " +
            "3 'coding' (role/skills based, practical), " +
            "2 'general' (general knowledge / industry awareness), " +
            "2 'analytical' (logic, problem-solving, aptitude). " +
            "Use short, clear question wording suitable for spoken answers.",
        },
      ],
      tool: {
        type: "function",
        function: {
          name: "submit_resume_analysis",
          description: "Return the structured resume analysis and interview question set.",
          parameters: {
            type: "object",
            properties: {
              role: { type: "string", description: "Best-fit job role" },
              skills: {
                type: "array",
                items: { type: "string" },
                description: "Key skills detected",
              },
              summary: { type: "string", description: "Short friendly summary" },
              questions: {
                type: "array",
                minItems: 7,
                maxItems: 7,
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    category: { type: "string", enum: ["coding", "general", "analytical"] },
                    text: { type: "string" },
                  },
                  required: ["id", "category", "text"],
                  additionalProperties: false,
                },
              },
            },
            required: ["role", "skills", "summary", "questions"],
            additionalProperties: false,
          },
        },
      },
    });

    return analysis;
  });

// ---------- 2. Evaluate interview ----------

const evalInput = z.object({
  role: z.string().min(1).max(200),
  qa: z
    .array(
      z.object({
        question: z.string().min(1).max(2000),
        category: z.enum(["coding", "general", "analytical"]),
        answer: z.string().max(5000),
        durationSec: z.number().min(0).max(3600),
      })
    )
    .min(1)
    .max(20),
});

export const evaluateInterview = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => evalInput.parse(raw))
  .handler(async ({ data }) => {
    const transcript = data.qa
      .map(
        (q, i) =>
          `Q${i + 1} [${q.category}] (${q.durationSec}s): ${q.question}\nA: ${
            q.answer.trim() || "(no answer given)"
          }`
      )
      .join("\n\n");

    const result = await callAITool<{
      overallScore: number;
      communicationScore: number;
      confidenceScore: number;
      strengths: string[];
      improvements: string[];
      perQuestion: { question: string; score: number; feedback: string }[];
      courses: { title: string; reason: string }[];
    }>({
      messages: [
        {
          role: "system",
          content:
            "You are a fair, encouraging interview evaluator. Score the candidate honestly. " +
            "Look for filler words ('um', 'uh', 'like'), hesitation, completeness, and clarity. " +
            "Empty / very short answers must score low.",
        },
        {
          role: "user",
          content: `Role: ${data.role}\n\nTranscript:\n${transcript}\n\nEvaluate now.`,
        },
      ],
      tool: {
        type: "function",
        function: {
          name: "submit_evaluation",
          description: "Return the full interview evaluation.",
          parameters: {
            type: "object",
            properties: {
              overallScore: { type: "number", minimum: 0, maximum: 100 },
              communicationScore: {
                type: "number",
                minimum: 0,
                maximum: 100,
                description: "Voice / clarity / articulation",
              },
              confidenceScore: {
                type: "number",
                minimum: 0,
                maximum: 100,
                description: "Based on filler words, hesitation, completeness",
              },
              strengths: {
                type: "array",
                minItems: 2,
                maxItems: 5,
                items: { type: "string" },
              },
              improvements: {
                type: "array",
                minItems: 2,
                maxItems: 5,
                items: { type: "string" },
              },
              perQuestion: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    question: { type: "string" },
                    score: { type: "number", minimum: 0, maximum: 100 },
                    feedback: { type: "string" },
                  },
                  required: ["question", "score", "feedback"],
                  additionalProperties: false,
                },
              },
              courses: {
                type: "array",
                minItems: 3,
                maxItems: 5,
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    reason: { type: "string" },
                  },
                  required: ["title", "reason"],
                  additionalProperties: false,
                },
              },
            },
            required: [
              "overallScore",
              "communicationScore",
              "confidenceScore",
              "strengths",
              "improvements",
              "perQuestion",
              "courses",
            ],
            additionalProperties: false,
          },
        },
      },
    });

    return result;
  });