import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Royal Dot | Banquet & Resort in Pilibhit",
  description:
    "Celebrate at The Royal Dot, a banquet and resort in Puranpur, Pilibhit. Explore our banquet hall, garden lawn, guest rooms, and online event booking enquiries.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
