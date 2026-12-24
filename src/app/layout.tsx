import type { ReactNode } from "react";
import "./app.css"
import { Toaster } from "@/components/ui/sonner";
import AuthBootstrap from "@/components/AuthBootstrap";
import AuthenticatedHeader from "@/components/AuthenticatedHeader";
import InvitationInbox from "@/components/InvitationInbox";

export const metadata = {
  title: "FlowBoard | Real-time collaborative Kanban",
  description: "Plan work together with live card updates, drag-and-drop boards, and role-based access.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="icon" type="image/svg+xml" href="/flowboard.svg" />
      </head>
      <body className="bg-background font-sans text-sm text-foreground">
        <AuthBootstrap />
        <AuthenticatedHeader />
        {children}
        <InvitationInbox />
        <Toaster />
      </body>
    </html>
  );
}
