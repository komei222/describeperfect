import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Description Builder",
  robots: { index: false, follow: false },
};

export default function BuilderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
