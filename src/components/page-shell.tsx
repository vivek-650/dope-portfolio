import type { ReactNode } from "react";
import Footer from "@/components/footer";

/** Everything that is not the home page: one calm column, same voice. */
export default function PageShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <>
      <div className="shell" data-wide={wide}>
        {children}
      </div>
      {/* The little man waits here, on the line above the footer. */}
      <div className="floor" data-perch="page" data-at="0.82" />
      <Footer />
    </>
  );
}
