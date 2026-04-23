import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Stepper } from "../../../../../stepper";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { loadState, saveState, type ResumeAnalysis } from "@/lib/interview-store";
import { Briefcase, Sparkles, ArrowRight, Code2, Brain, Globe2 } from "lucide-react";

export const Route = createFileRoute("/analysis")({
  head: () => ({
    meta: [
      { title: "Resume Analysis – AI Interview Coach" },
      {
        name: "description",
        content: "We analyzed your resume and prepared a tailored interview.",
      },
    ],
  }),
  component: AnalysisPage,
});

const categoryMeta = {
  coding: { label: "Role-based", icon: Code2, color: "text-primary" },
  general: { label: "General knowledge", icon: Globe2, color: "text-accent" },
  analytical: { label: "Analytical", icon: Brain, color: "text-success" },
} as const;

function AnalysisPage() {
  const navigate = useNavigate();
  const [analysis, setAnalysis] = useState<ResumeAnalysis | null>(null);

  // Load from sessionStorage on mount (client-only) and bounce home if missing
  useEffect(() => {
    const s = loadState();
    if (!s.analysis) {
      navigate({ to: "/" });
      return;
    }
    setAnalysis(s.analysis);
  }, [navigate]);

  if (!analysis) {
    return (
      <main className="flex min-h-screen items-center justify-center text-muted-foreground">
        Loading…
      </main>
    );
  }

  const startInterview = () => {
    const s = loadState();
    saveState({ ...s, answers: [], startedAt: Date.now(), finishedAt: null });
    navigate({ to: "/interview" });
  };

  return (
    <main className="min-h-screen px-4 py-10 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <Stepper current={2} />

        {/* Role hero */}
        <Card className="mb-6 overflow-hidden border-0 p-0 shadow-elegant">
          <div className="bg-gradient-primary px-6 py-8 text-primary-foreground sm:px-10">
            <div className="flex items-center gap-2 text-xs font-medium opacity-90">
              <Sparkles className="h-3.5 w-3.5" /> Best-fit role detected
            </div>
            <h1 className="mt-2 flex items-center gap-3 text-3xl font-bold sm:text-4xl">
              <Briefcase className="h-7 w-7" />
              {analysis.role}
            </h1>
            <p className="mt-3 max-w-2xl text-sm text-primary-foreground/90 sm:text-base">
              {analysis.summary}
            </p>
          </div>

          <div className="space-y-5 bg-card px-6 py-6 sm:px-10">
            <div>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Skills we picked up
              </h2>
              <div className="flex flex-wrap gap-2">
                {analysis.skills.map((s) => (
                  <Badge
                    key={s}
                    variant="secondary"
                    className="rounded-full px-3 py-1 text-xs font-medium"
                  >
                    {s}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* Question preview */}
        <Card className="mb-6 border-0 bg-card p-6 shadow-soft sm:p-8">
          <h2 className="mb-1 text-lg font-semibold">Your interview ({analysis.questions.length} questions)</h2>
          <p className="mb-5 text-sm text-muted-foreground">
            A mix of role-based, general knowledge, and analytical questions.
          </p>
          <ul className="space-y-3">
            {analysis.questions.map((q, i) => {
              const meta = categoryMeta[q.category];
              const Icon = meta.icon;
              return (
                <li
                  key={q.id}
                  className="flex items-start gap-3 rounded-lg border border-border bg-background/60 p-3"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
                    {i + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`mb-1 flex items-center gap-1.5 text-xs font-medium ${meta.color}`}>
                      <Icon className="h-3.5 w-3.5" /> {meta.label}
                    </div>
                    <p className="text-sm text-foreground">{q.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <Link
            to="/"
            className="text-center text-sm text-muted-foreground hover:text-foreground"
          >
            ← Upload a different resume
          </Link>
          <Button
            onClick={startInterview}
            size="lg"
            className="h-12 bg-gradient-primary text-base font-semibold shadow-elegant hover:opacity-95"
          >
            Start interview <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </div>
    </main>
  );
}