import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Stepper } from "../../../../../stepper";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { analyzeResume } from "@/lib/interview.functions";
import { loadState, resetState, saveState } from "@/lib/interview-store";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { Upload, FileText, Sparkles, Mic, BarChart3 } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI Interview Coach – Practice interviews from your resume" },
      {
        name: "description",
        content:
          "Upload your resume and get a personalized AI interview with voice answers, scoring, and feedback in minutes.",
      },
      { property: "og:title", content: "AI Interview Coach" },
      {
        property: "og:description",
        content:
          "Personalized AI interviews from your resume — voice or text, with confidence and improvement scores.",
      },
    ],
  }),
  component: HomePage,
});

// Read a File into base64 (without the data: prefix). The server function
// will turn this back into a real File on the server side.
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const r = reader.result as string;
      const comma = r.indexOf(",");
      resolve(comma >= 0 ? r.slice(comma + 1) : r);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function HomePage() {
  const navigate = useNavigate();
  const analyzeFn = useServerFn(analyzeResume);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = (f: File | null | undefined) => {
    if (!f) return;
    const ok = /\.(pdf|docx|txt)$/i.test(f.name);
    if (!ok) {
      toast.error("Please upload a PDF, DOCX, or TXT file.");
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      toast.error("File too large. Max size is 5MB.");
      return;
    }
    setFile(f);
  };

  const onSubmit = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const fileBase64 = await fileToBase64(file);
      const analysis = await analyzeFn({
        data: { fileName: file.name, fileBase64 },
      });
      // Reset any previous run, then save the fresh analysis
      resetState();
      const state = loadState();
      saveState({ ...state, analysis });
      navigate({ to: "/analysis" });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen px-4 py-10 sm:py-16">
      <Toaster richColors position="top-center" />
      <div className="mx-auto max-w-5xl">
        {/* Hero */}
        <div className="mb-10 text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-card px-4 py-1.5 text-xs font-medium text-muted-foreground shadow-soft">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            
          </div>
          <h1 className="bg-gradient-primary bg-clip-text text-4xl font-bold tracking-tight text-transparent sm:text-6xl">
            AI Interview Coach
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Upload your resume. We&apos;ll detect your best-fit role, ask 7 tailored
            questions, and grade your voice, confidence, and answers.
          </p>
        </div>

        <Stepper current={1} />

        {/* Upload card */}
        <Card className="mx-auto max-w-2xl border-0 bg-card p-6 shadow-elegant sm:p-8">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={[
              "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-smooth",
              dragOver
                ? "border-primary bg-primary/5"
                : "border-border hover:border-primary/50 hover:bg-muted/40",
            ].join(" ")}
          >
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-primary text-primary-foreground shadow-glow">
              {file ? <FileText className="h-7 w-7" /> : <Upload className="h-7 w-7" />}
            </div>
            {file ? (
              <>
                <p className="text-base font-semibold text-foreground">{file.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {(file.size / 1024).toFixed(1)} KB · click to change
                </p>
              </>
            ) : (
              <>
                <p className="text-base font-semibold text-foreground">
                  Drop your resume here, or click to browse
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Supports PDF, DOCX, TXT · max 5 MB
                </p>
              </>
            )}
          </label>

          <Button
            onClick={onSubmit}
            disabled={!file || busy}
            size="lg"
            className="mt-6 h-12 w-full bg-gradient-primary text-base font-semibold shadow-elegant hover:opacity-95"
          >
            {busy ? "Analyzing your resume…" : "Analyze & Start"}
          </Button>
        </Card>

        {/* Feature strip */}
        <div className="mx-auto mt-12 grid max-w-4xl gap-4 sm:grid-cols-3">
          {[
            {
              icon: FileText,
              title: "Smart resume parsing",
              text: "AI reads your skills and picks the right role.",
            },
            {
              icon: Mic,
              title: "Voice or text answers",
              text: "Speak naturally, or type — your choice.",
            },
            {
              icon: BarChart3,
              title: "Detailed scoring",
              text: "Confidence, clarity, and per-question feedback.",
            },
          ].map((f) => (
            <Card key={f.title} className="border-0 bg-card/70 p-5 shadow-soft backdrop-blur">
              <f.icon className="mb-3 h-5 w-5 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">{f.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{f.text}</p>
            </Card>
          ))}
        </div>
      </div>
    </main>
  );
}
