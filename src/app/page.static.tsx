import { Suspense } from "react";
import { StaticApp } from "@/static/static-app";

/** Home page of the site without a server. It reads the address in the browser instead. */
export default function Page() {
  return (
    <Suspense fallback={<div className="h-dvh bg-page" />}>
      <StaticApp />
    </Suspense>
  );
}
