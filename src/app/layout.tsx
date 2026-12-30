import "./globals.css"; import type { ReactNode } from "react";
export const metadata = { title: "SalesPilot", description: "Sales analytics dashboard" };
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
