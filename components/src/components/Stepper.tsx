import { Link, useRouter } from "@tanstack/react-router";

const steps = [
  { n: 1, label: "Upload", path: "/" },
  { n: 2, label: "Analysis", path: "/analysis" },
  { n: 3, label: "Interview", path: "/interview" },
  { n: 4, label: "Results", path: "/results" },
] as const;

export function Stepper({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <nav className="mx-auto mb-8 w-full max-w-3xl" aria-label="Progress">
      <ol className="flex items-center justify-between gap-2">
        {steps.map((s, i) => {
          const active = s.n === current;
          const done = s.n < current;
          return (
            <li key={s.n} className="flex flex-1 items-center">
              <div className="flex flex-col items-center gap-1.5">
                <div
                  className={[
                    "flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold transition-smooth",
                    done && "bg-success text-success-foreground",
                    active && "bg-gradient-primary text-primary-foreground shadow-glow",
                    !done && !active && "bg-muted text-muted-foreground",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {done ? "✓" : s.n}
                </div>
                <span
                  className={[
                    "text-xs font-medium",
                    active ? "text-foreground" : "text-muted-foreground",
                  ].join(" ")}
                >
                  {s.label}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div
                  className={[
                    "mx-2 mb-5 h-0.5 flex-1 rounded transition-smooth",
                    s.n < current ? "bg-success" : "bg-border",
                  ].join(" ")}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
