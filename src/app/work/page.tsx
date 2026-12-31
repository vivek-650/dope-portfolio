import type { Metadata } from "next";
import Markdown from "react-markdown";
import PageShell from "@/components/page-shell";
import { DATA, getWorkStatusBadge } from "@/data/resume";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Where Vivek has worked",
  description: "Lumos Logic, Waegoo, Asan Innovators and Escenems, with dates.",
};

export default function WorkPage() {
  return (
    <PageShell>
      <main>
        <h1>Where I&apos;ve worked</h1>
        <ol className="jobs">
          {DATA.work.map((w, i) => {
            const badge = getWorkStatusBadge(i);
            const tools: readonly string[] = w.technologies;
            return (
              <li key={w.company}>
                <p className="jobs-when">{w.start ? `${w.start} to ${w.end}` : w.end}</p>
                <div>
                  <h2>
                    {w.company}
                    {badge && <span className={cn("tag", badge.className)}>{badge.label}</span>}
                  </h2>
                  <p className="jobs-role">{w.title}</p>
                  <div className="prose">
                    <Markdown>{w.description}</Markdown>
                  </div>
                  {tools.length > 0 && <p className="jobs-tools">{tools.join(", ")}</p>}
                </div>
              </li>
            );
          })}
        </ol>
        <h2 className="jobs-school">School</h2>
        <ol className="jobs">
          {DATA.education.map((e) => (
            <li key={e.school}>
              <p className="jobs-when">
                {e.start} to {e.end}
              </p>
              <div>
                <h2>
                  <a href={e.href} target="_blank" rel="noopener noreferrer">
                    {e.school}
                  </a>
                </h2>
                <p className="jobs-role">{e.degree}</p>
              </div>
            </li>
          ))}
        </ol>
      </main>
    </PageShell>
  );
}
