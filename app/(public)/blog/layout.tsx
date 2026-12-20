import type { ReactNode } from "react";
import { BlogAdSense } from "@/components/ads/BlogAdSense";

export default function BlogLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <BlogAdSense />
    </>
  );
}
