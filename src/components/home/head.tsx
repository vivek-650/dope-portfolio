import type { ReactNode } from "react";
import { RiseText, Settle } from "./rise";

/** Every section opens the same way: one centred line, then one quiet one. */
export default function Head({ title, accent, children }: { title: string; accent?: string; children?: ReactNode }) {
  return (
    <header className="head">
      <RiseText text={title} accent={accent} />
      {children && (
        <Settle>
          <p className="sub">{children}</p>
        </Settle>
      )}
    </header>
  );
}
