import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "Smart Attendance System · Face Recognition",
  description:
    "Face recognition based smart attendance system with dataset enrollment, live laptop camera / ESP32-CAM capture and attendance reports.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen text-slate-100 antialiased">
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="flex-1 min-w-0 px-4 pb-16 pt-6 sm:px-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
