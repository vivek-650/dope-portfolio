"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import UmamiAnalytics from "@/components/analytics/umami-analytics";
import VisitorMilestoneDialog from "@/components/celebration/visitor-milestone-dialog";
import Navbar from "@/components/navbar";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";

const Laptop = dynamic(() => import("@/components/laptop/laptop"), { ssr: false });
const MiniVivek = dynamic(() => import("@/components/mini/mini-vivek"), { ssr: false });

export function RootLayoutClient({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <TooltipProvider delayDuration={0}>
        {/* The page. During the opening film this whole element is the laptop's screen. */}
        <div id="stage">
          <Navbar />
          {children}
          <div id="stage-shade" aria-hidden />
        </div>
        <Laptop />
        <MiniVivek />
        <VisitorMilestoneDialog />
        <UmamiAnalytics />
      </TooltipProvider>
    </ThemeProvider>
  );
}
