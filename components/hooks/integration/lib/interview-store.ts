/**
 * Tiny session-based store for the interview flow.
 * Why sessionStorage? — keeps things simple (no DB / login needed for v1)
 * and clears automatically when the user closes the tab.
 */

export type Question = {
  id: string;
  category: "coding" | "general" | "analytical";
  text: string;
};

export type Answer = {
  questionId: string;
  text: string;
  durationSec: number;
};

export type ResumeAnalysis = {
  role: string;
  skills: string[];
  summary: string;
  questions: Question[];
};

export type InterviewState = {
  analysis: ResumeAnalysis | null;
  answers: Answer[];
  startedAt: number | null;
  finishedAt: number | null;
};

const KEY = "ai-interview-state";

const empty: InterviewState = {
  analysis: null,
  answers: [],
  startedAt: null,
  finishedAt: null,
};

export function loadState(): InterviewState {
  if (typeof window === "undefined") return empty;
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as InterviewState) : empty;
  } catch {
    return empty;
  }
}

export function saveState(state: InterviewState) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(KEY, JSON.stringify(state));
}

export function resetState() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(KEY);
}