import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Stepper } from "../../../../../stepper";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { evaluateInterview } from "@/lib/interview.functions";
import { loadState, resetState } from "@/lib/interview-store";
import {
  Trophy,
  Mic,
  Sparkles,
  TrendingUp,
  CheckCircle2,
  Lightbulb,
  GraduationCap,
  Clock,
  RotateCcw,
} from "lucide-react";

export const Route = createFileRoute("/results")({
  head: () => ({
    meta: [
      { title: "Your Results – AI Interview Coach" },
      {
        name: "description",
        content: "See your interview scores, confidence, and personalized improvement tips.",
      },
    ],
  }),
  component: ResultsPage,
});

type Evaluation = Awaited<ReturnType<typeof evaluateInterview>>;

function ScoreRing({ score, label }: { score: number; label: string }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  const off = c - (Math.max(0, Math.min(100, score)) / 100) * c;
  const color =
    score >= 80 ? "var(--success)" : score >= 60 ? "var(--accent)" : "var(--destructive)";
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative h-24 w-24">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r={r} stroke="var(--muted)" strokeWidth="8" fill="none" />
          <circle
            cx="50"
            cy="50"
            r={r}
            stroke={color}
            strokeWidth="8"
            fill="none"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={off}
            style={{ transition: "stroke-dashoffset 1s ease" }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-2xl font-bold text-foreground">
          {Math.round(score)}
        </div>
      </div>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
    </div>
  );
}

function ResultsPage() {
  const navigate = useNavigate();
  const evalFn = useServerFn(evaluateInterview);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [loading, setLoading] = useState(true);
  const [totalSec, setTotalSec] = useState(0);
  const [role, setRole] = useState("");

  useEffect(() => {
    const s = loadState();
    if (!s.analysis || s.answers.length === 0) {
      navigate({ to: "/" });
      return;
    }
    setRole(s.analysis.role);
    if (s.startedAt && s.finishedAt) {
      setTotalSec(Math.round((s.finishedAt - s.startedAt) / 1000));
    }

    // Build the Q&A pairs the server expects
    const qa = s.analysis.questions.map((q) => {
      const a = s.answers.find((x) => x.questionId === q.id);
      return {
        question: q.text,
        category: q.category,
        answer: a?.text ?? "",
        durationSec: a?.durationSec ?? 0,
      };
    });

    evalFn({ data: { role: s.analysis.role, qa } })
      .then((res) => setEvaluation(res))
      .catch((e: unknown) => {
        const msg = e instanceof Error ? e.message : "Could not evaluate interview";
        toast.error(msg);
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const restart = () => {
    resetState();
    navigate({ to: "/" });
  };

  const fmtTime = (s: number) => {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}m ${r}s`;
  };

  return (
    <main className="min-h-screen px-4 py-10 sm:py-14">
      <Toaster richColors position="top-center" />
      <div className="mx-auto max-w-5xl">
        <Stepper current={4} />

        {loading && (
          <Card className="border-0 bg-card p-10 text-center shadow-elegant">
            <div className="mx-auto mb-4 flex h-14 w-14 animate-pulse items-center justify-center rounded-full bg-gradient-primary text-primary-foreground shadow-glow">
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-semibold">Evaluating your interview…</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              The AI is reviewing every answer. This usually takes 10–20 seconds.
            </p>
          </Card>
        )}

        {!loading && !evaluation && (
          <Card className="border-0 bg-card p-10 text-center shadow-elegant">
            <h2 className="text-xl font-semibold">We couldn&apos;t generate your results.</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Please try the interview again.
            </p>
            <Button onClick={restart} className="mt-5 bg-gradient-primary">
              <RotateCcw className="mr-1.5 h-4 w-4" /> Start over
            </Button>
          </Card>
        )}

        {!loading && evaluation && (
          <>
            {/* Hero scores */}
            <Card className="mb-6 overflow-hidden border-0 p-0 shadow-elegant">
              <div className="bg-gradient-primary px-6 py-7 text-primary-foreground sm:px-10">
                <div className="flex items-center gap-2 text-xs font-medium opacity-90">
                  <Trophy className="h-3.5 w-3.5" /> {role}
                </div>
                <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Your Interview Results</h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-primary-foreground/90">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-4 w-4" /> {fmtTime(totalSec)}
                  </span>
                  <span>•</span>
                  <span>{evaluation.perQuestion.length} questions evaluated</span>
                </p>
              </div>

              <div className="grid grid-cols-3 gap-4 bg-card px-6 py-8 sm:px-10">
                <ScoreRing score={evaluation.overallScore} label="Overall" />
                <ScoreRing score={evaluation.communicationScore} label="Voice / Clarity" />
                <ScoreRing score={evaluation.confidenceScore} label="Confidence" />
              </div>
            </Card>

            {/* Strengths / Improvements */}
            <div className="mb-6 grid gap-4 sm:grid-cols-2">
              <Card className="border-0 bg-card p-6 shadow-soft">
                <div className="mb-3 flex items-center gap-2 text-success">
                  <CheckCircle2 className="h-5 w-5" />
                  <h3 className="text-base font-semibold text-foreground">Strengths</h3>
                </div>
                <ul className="space-y-2.5">
                  {evaluation.strengths.map((s, i) => (
                    <li key={i} className="flex gap-2 text-sm text-foreground">
                      <span className="text-success">•</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="border-0 bg-card p-6 shadow-soft">
                <div className="mb-3 flex items-center gap-2 text-accent">
                  <Lightbulb className="h-5 w-5" />
                  <h3 className="text-base font-semibold text-foreground">Areas to improve</h3>
                </div>
                <ul className="space-y-2.5">
                  {evaluation.improvements.map((s, i) => (
                    <li key={i} className="flex gap-2 text-sm text-foreground">
                      <span className="text-accent">•</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>

            {/* Per-question breakdown */}
            <Card className="mb-6 border-0 bg-card p-6 shadow-soft sm:p-8">
              <div className="mb-4 flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                <h3 className="text-base font-semibold">Question-by-question</h3>
              </div>
              <ul className="space-y-4">
                {evaluation.perQuestion.map((q, i) => (
                  <li key={i} className="rounded-lg border border-border bg-background/60 p-4">
                    <div className="mb-2 flex items-start justify-between gap-3">
                      <p className="text-sm font-medium text-foreground">
                        Q{i + 1}. {q.question}
                      </p>
                      <span
                        className={[
                          "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          q.score >= 80
                            ? "bg-success/15 text-success"
                            : q.score >= 60
                              ? "bg-accent/20 text-accent-foreground"
                              : "bg-destructive/15 text-destructive",
                        ].join(" ")}
                      >
                        {Math.round(q.score)}/100
                      </span>
                    </div>
                    <Progress value={q.score} className="mb-2 h-1.5" />
                    <p className="text-xs leading-relaxed text-muted-foreground">{q.feedback}</p>
                  </li>
                ))}
              </ul>
            </Card>

            {/* Courses */}
            <Card className="mb-8 border-0 bg-card p-6 shadow-soft sm:p-8">
              <div className="mb-4 flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-primary" />
                <h3 className="text-base font-semibold">Recommended next steps</h3>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {evaluation.courses.map((c, i) => (
                  <li
                    key={i}
                    className="rounded-lg border border-border bg-background/60 p-4 transition-smooth hover:border-primary/40"
                  >
                    <p className="text-sm font-semibold text-foreground">{c.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{c.reason}</p>
                  </li>
                ))}
              </ul>
            </Card>

            <div className="flex flex-col-reverse items-center gap-3 sm:flex-row sm:justify-between">
              <Link
                to="/"
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                ← Back home
              </Link>
              <Button
                onClick={restart}
                size="lg"
                className="h-12 bg-gradient-primary font-semibold shadow-elegant hover:opacity-95"
              >
                <RotateCcw className="mr-1.5 h-4 w-4" />
                Try another interview
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}