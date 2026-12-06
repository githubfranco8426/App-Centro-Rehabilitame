"use client";
import { GoogleAnalytics } from "@next/third-parties/google";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
export function ClinicalSafeAnalytics({ id }: { id: string }) {
  const pathname = usePathname();
  const privatePath = pathname.startsWith("/admin");
  useEffect(() => {
    // Also disable an existing GA instance after navigation from a public page.
    (window as unknown as Record<string, unknown>)[`ga-disable-${id}`] =
      privatePath;
  }, [id, privatePath]);
  return privatePath ? null : <GoogleAnalytics gaId={id} />;
}
