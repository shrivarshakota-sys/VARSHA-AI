import { Lightbulb, PenLine, Search, Sparkles } from "lucide-react";

const STARTERS = [
  { icon: Lightbulb, label: "Explain a difficult concept", prompt: "Explain the concept of vector embeddings in simple terms." },
  { icon: PenLine, label: "Help me write something", prompt: "Help me write a short professional email to a client about a project delay." },
  { icon: Search, label: "Analyze a problem", prompt: "Analyze the pros and cons of building a web app with a Django backend and a React frontend." },
  { icon: Sparkles, label: "Generate creative ideas", prompt: "Generate ten creative project ideas for a final-year college AI application." },
];

export function EmptyState({ onPick }: { onPick: (prompt: string) => void }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 py-10 text-center sm:py-16">
      <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        What can I help you with?
      </h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
        Ask questions, explore ideas, solve problems, and create something useful.
      </p>

      <div className="mt-8 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
        {STARTERS.map(({ icon: Icon, label, prompt }) => (
          <button
            key={label}
            type="button"
            onClick={() => onPick(prompt)}
            className="group flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 text-left transition-colors hover:border-accent/50 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent-soft"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink-muted transition-colors group-hover:text-accent-soft">
              <Icon size={15} />
            </span>
            <span className="text-sm text-ink-muted transition-colors group-hover:text-ink">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
