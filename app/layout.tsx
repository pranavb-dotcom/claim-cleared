import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Claim Cleared Know what your health policy pays before you're in hospital",
  description:
    "Upload your health insurance policy. See the rules that cut claims, estimate what a hospital bill will cost you, ask questions with the exact clause, and fight a rejection.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
