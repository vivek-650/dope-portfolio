import type { Metadata } from "next";
import Image from "next/image";
import PageShell from "@/components/page-shell";
import { DATA } from "@/data/resume";
import { SHELF } from "@/data/story";

export const metadata: Metadata = {
  title: "Things Vivek has made",
  description: "Every project, with the story behind it.",
};

export default function ProjectsPage() {
  return (
    <PageShell wide>
      <main>
        <h1>Things I&apos;ve made</h1>
        <div className="all">
          {DATA.projects.map((p) => {
            const told = SHELF.find((s) => s.title === p.title);
            return (
              <a key={p.title} href={p.href} target="_blank" rel="noopener noreferrer" className="all-row">
                <span className="all-art">
                  <Image src={p.image} alt="" fill sizes="(max-width: 700px) 92vw, 300px" />
                </span>
                <span className="all-say">
                  <b>{p.title}</b>
                  <span>{told?.story ?? p.description}</span>
                  <small>{p.technologies.join(", ")}</small>
                </span>
                <time>{p.dates}</time>
              </a>
            );
          })}
        </div>
      </main>
    </PageShell>
  );
}
