import type { Metadata } from "next";
import type { ReactNode } from "react";
//
import "./workspace.css";
import "../src/index.css";
import "../src/App.css";
import "../src/ContributionCalendar.css";

export const metadata: Metadata = {
  title: "Let'sGOo College Management",
  description: "College management workspace",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {/* <AuthProvider session={null}>{children}</AuthProvider> */}
      </body>
    </html>
  );
}
