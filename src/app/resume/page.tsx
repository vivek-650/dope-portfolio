import type { Metadata } from "next";
import PageShell from "@/components/page-shell";
import { RiseText } from "@/components/home/rise";

export const metadata: Metadata = { title: "Résumé, Vivek Anand" };

const RESUME_FILE = "/VivekAnandSDE.pdf";

export default function ResumePage() {
  return (
    <PageShell>
      <RiseText as="h1" text="Résumé" />
      <a className="btn" href={RESUME_FILE} download>
        Download the PDF
      </a>
      <a className="btn btn-quiet" href={RESUME_FILE} target="_blank" rel="noopener noreferrer">
        Open it in a tab
      </a>
      <iframe title="Vivek Anand's résumé" src="https://drive.google.com/file/d/1xpODNTrdQof-jVRVlM4zBebrYlxtwUJ-/preview" className="resume-frame" />
    </PageShell>
  );
}
