import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/overpass";
import "./globals.css";

export const metadata: Metadata = {
  title: "Norman Door",
  description: "Checks live web pages against Don Norman's design principles.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
