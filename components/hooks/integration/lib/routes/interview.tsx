import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useScribe, CommitStrategy } from "@elevenlabs/react";
import { Stepper } from "../../../../../stepper";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import {
  loadState,
  saveState,
  type Answer,
  type Question,
  type ResumeAnalysis,
} from "@/lib/interview-store";
import { getScribeToken } from "@/lib/elevenlabs.functions";
import { Mic, MicOff, Volume2, ArrowRight, Camera, CameraOff } from "lucide-react";

export const Route = createFileRoute("/interview")({
  head: () => ({
    meta: [
      { title: "Interview – AI Interview Coach" },
      {
        name: "description",
        content: "Answer your tailored interview by voice or text.",
      },
    ],
  }),
  component: InterviewPage,
});

const QUESTION_SECONDS = 90;

function speak(text: string, onDone?: () => void) {
  if (typeof window === "undefined" || !window.speechSynthesis) {
    onDone?.();
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1;
  u.pitch = 1;
  u.onend = () => onDone?.();
  u.onerror = () => onDone?.();
  window.speechSynthesis.speak(u);
}

function InterviewPage() {
  const navigate = useNavigate();
  const [analysis, setAnalysis] = useState<ResumeAnalysis | null>(null);
  const [idx, setIdx] = useState(0);
  const [answer, setAnswer] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(QUESTION_SECONDS);
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [questionStartedAt, setQuestionStartedAt] = useState<number>(Date.now());

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const baseTranscriptRef = useRef<string>(""); // committed text typed/spoken before current partial
  const liveAnswerRef = useRef<string>(""); // always-current transcript (incl. interim partials)

  // ElevenLabs Realtime Speech-to-Text
  const scribe = useScribe({
    modelId: "scribe_v2_realtime",
    commitStrategy: CommitStrategy.VAD,
    onPartialTranscript: (data: { text: string }) => {
      const merged = (baseTranscriptRef.current + data.text).trimStart();
      liveAnswerRef.current = merged;
      setAnswer(merged);
    },
    onCommittedTranscript: (data: { text: string }) => {
      baseTranscriptRef.current = (baseTranscriptRef.current + data.text + " ").trimStart();
      liveAnswerRef.current = baseTranscriptRef.current;
      setAnswer(baseTranscriptRef.current);
    },
  });

  // 1) Load analysis or bounce home
  useEffect(() => {
    const s = loadState();
    if (!s.analysis) {
      navigate({ to: "/" });
      return;
    }
    setAnalysis(s.analysis);
  }, [navigate]);

  // 2) Start camera (best effort)
  useEffect(() => {
    if (!cameraOn) return;
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: true, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() => {
        // Camera optional — silently disable
        setCameraOn(false);
      });
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [cameraOn]);

  // 3) Read out the question + reset timer when question changes
  const currentQ: Question | undefined = analysis?.questions[idx];
  useEffect(() => {
    if (!currentQ) return;
    setAnswer("");
    liveAnswerRef.current = "";
    setSecondsLeft(QUESTION_SECONDS);
    setQuestionStartedAt(Date.now());
    // Make sure mic is off while the question is being read aloud
    baseTranscriptRef.current = "";
    try {
      scribe.disconnect();
    } catch {
      /* noop */
    }
    setIsRecording(false);
    setIsSpeaking(true);
    speak(currentQ.text, () => {
      // Small grace period so the tail of the TTS audio doesn't bleed into the mic
      setTimeout(() => setIsSpeaking(false), 350);
    });
    return () => {
      window.speechSynthesis?.cancel();
      setIsSpeaking(false);
    };
  }, [currentQ?.id]);

  // 4) Countdown timer
  useEffect(() => {
    if (!currentQ) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(t);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [currentQ?.id]);

  // Cleanup recognition on unmount
  useEffect(() => {
    return () => {
      try {
        scribe.disconnect();
      } catch {
        /* noop */
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!analysis || !currentQ) {
    return (
      <main className="flex min-h-screen items-center justify-center text-muted-foreground">
        Loading…
      </main>
    );
  }

  const total = analysis.questions.length;

  const toggleMic = async () => {
    if (isRecording) {
      console.log("[mic] user stopped recording");
      try {
        scribe.disconnect();
      } catch (e) {
        console.warn("[mic] disconnect threw", e);
      }
      setIsRecording(false);
      return;
    }
    if (isSpeaking) {
      toast.info("Please wait — the question is being read aloud.");
      return;
    }
    // Stop any leftover TTS so it doesn't interfere with the mic
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* noop */
    }

    // Proactively ask for mic permission so the user sees the prompt
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch (err) {
      const e = err as { name?: string; message?: string };
      console.error("[mic] getUserMedia failed", e);
      if (e?.name === "NotAllowedError") {
        toast.error("Microphone blocked. Click the lock icon in the address bar and allow mic.");
      } else if (e?.name === "NotFoundError") {
        toast.error("No microphone found on this device.");
      } else if (e?.name === "NotReadableError") {
        toast.error("Microphone is being used by another app. Close it and try again.");
      } else {
        toast.error(`Could not access microphone: ${e?.message ?? e?.name ?? "unknown"}`);
      }
      return;
    }

    // Seed base with whatever is already in the textarea (typed text)
    baseTranscriptRef.current = answer ? answer.trim() + " " : "";

    try {
      // Get a fresh single-use token from our server function
      const { token } = await getScribeToken();
      console.log("[mic] got Scribe token, connecting…");

      await scribe.connect({
        token,
        microphone: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      setIsRecording(true);
      toast.success("Listening… speak your answer.");
    } catch (err) {
      console.error("[mic] scribe connect failed", err);
      const msg = err instanceof Error ? err.message : "Could not start microphone.";
      toast.error(`Voice input failed: ${msg}. You can still type your answer.`);
      setIsRecording(false);
    }
  };

  const submitAndNext = () => {
    try {
      scribe.disconnect();
    } catch {
      /* noop */
    }
    setIsRecording(false);
    const durationSec = Math.min(
      QUESTION_SECONDS,
      Math.round((Date.now() - questionStartedAt) / 1000)
    );
    // Prefer the live transcript ref — it always has the freshest spoken text,
    // even if React state hasn't flushed the last interim result yet.
    const finalText = (liveAnswerRef.current || answer).trim();
    const next: Answer = {
      questionId: currentQ.id,
      text: finalText,
      durationSec,
    };
    const s = loadState();
    const answers = [...s.answers.filter((a) => a.questionId !== currentQ.id), next];
    saveState({ ...s, answers });

    if (idx + 1 >= total) {
      saveState({ ...loadState(), finishedAt: Date.now() });
      navigate({ to: "/results" });
    } else {
      setIdx(idx + 1);
    }
  };

  const isLast = idx + 1 === total;
  const progress = (secondsLeft / QUESTION_SECONDS) * 100;
  const lowTime = secondsLeft <= 15;

  return (
    <main className="min-h-screen px-4 py-10 sm:py-14">
      <Toaster richColors position="top-center" />
      <div className="mx-auto max-w-5xl">
        <Stepper current={3} />

        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          {/* Question card */}
          <Card className="border-0 bg-card p-6 shadow-elegant sm:p-8">
            <div className="mb-4 flex items-center justify-between">
              <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs">
                Question {idx + 1} of {total}
              </Badge>
              <span
                className={[
                  "font-mono text-sm font-semibold tabular-nums",
                  lowTime ? "text-destructive" : "text-muted-foreground",
                ].join(" ")}
              >
                {secondsLeft}s
              </span>
            </div>
            <Progress value={progress} className="mb-6 h-1.5" />

            <div className="mb-2 text-xs font-medium uppercase tracking-wide text-primary">
              {currentQ.category === "coding"
                ? "Role-based"
                : currentQ.category === "general"
                  ? "General knowledge"
                  : "Analytical"}
            </div>
            <h2 className="text-xl font-semibold leading-snug text-foreground sm:text-2xl">
              {currentQ.text}
            </h2>

            <div className="mt-3 flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={isSpeaking}
                onClick={() => {
                  setIsSpeaking(true);
                  // Auto-stop mic so the replayed audio isn't captured
                  try {
                    scribe.disconnect();
                  } catch {
                    /* noop */
                  }
                  setIsRecording(false);
                  speak(currentQ.text, () => {
                    setTimeout(() => setIsSpeaking(false), 350);
                  });
                }}
                className="text-muted-foreground hover:text-foreground"
              >
                <Volume2 className="mr-1.5 h-4 w-4" />
                {isSpeaking ? "Reading question…" : "Replay question"}
              </Button>
            </div>

            <div className="mt-6">
              <label className="mb-2 block text-xs font-medium text-muted-foreground">
                Your answer (speak or type)
              </label>
              <Textarea
                value={answer}
                onChange={(e) => {
                  setAnswer(e.target.value);
                  liveAnswerRef.current = e.target.value;
                }}
                placeholder="Start speaking by tapping the mic, or just type here…"
                rows={6}
                className="resize-none text-base"
              />

              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <Button
                  variant={isRecording ? "destructive" : "outline"}
                  onClick={toggleMic}
                  disabled={isSpeaking}
                  className="gap-2"
                >
                  {isSpeaking ? (
                    <>
                      <MicOff className="h-4 w-4" /> Mic paused (speaker on)
                    </>
                  ) : isRecording ? (
                    <>
                      <MicOff className="h-4 w-4" /> Stop recording
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" /> Speak answer
                    </>
                  )}
                </Button>
                <Button
                  onClick={submitAndNext}
                  size="lg"
                  className="h-11 bg-gradient-primary font-semibold shadow-soft hover:opacity-95"
                >
                  {isLast ? "Finish & see results" : "Next question"}
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
              {isRecording && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-destructive">
                  <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-destructive" />
                  Listening… speak naturally.
                </p>
              )}
            </div>
          </Card>

          {/* Webcam side panel */}
          <Card className="overflow-hidden border-0 bg-card p-0 shadow-soft">
            <div className="relative aspect-square w-full bg-muted sm:aspect-[4/5] lg:aspect-square">
              {cameraOn ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                  <CameraOff className="h-8 w-8" />
                </div>
              )}
              {cameraOn && (
                <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-background/80 px-2 py-1 text-[11px] font-medium text-foreground backdrop-blur">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-destructive" />
                  Live
                </div>
              )}
            </div>
            <div className="space-y-2 p-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCameraOn((v) => !v)}
                className="w-full justify-center text-xs text-muted-foreground"
              >
                {cameraOn ? (
                  <>
                    <CameraOff className="mr-1.5 h-3.5 w-3.5" /> Turn camera off
                  </>
                ) : (
                  <>
                    <Camera className="mr-1.5 h-3.5 w-3.5" /> Turn camera on
                  </>
                )}
              </Button>
              <p className="text-center text-[11px] leading-snug text-muted-foreground">
                Camera is preview-only.
                <br />
                Nothing is recorded or uploaded.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}