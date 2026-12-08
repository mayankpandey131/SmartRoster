
import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";

import "./globals.css";
import Sidebar from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "SmartRoster | Workforce Management",
  description: "Smart Roster Management System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-100 antialiased">
        <ClerkProvider>
          <div className="flex min-h-screen">
            <Suspense
              fallback={
                <div className="w-64 shrink-0 bg-slate-950" />
              }
            >
              <Sidebar />
            </Suspense>

            <div className="min-w-0 flex-1">
              {children}
            </div>
          </div>
        </ClerkProvider>
      </body>
    </html>
  );
}
