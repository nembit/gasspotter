import Link from "next/link";
import { buttonStyle } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="sign w-full max-w-md p-8 text-center">
        <h1 className="font-sign text-5xl leading-none font-bold">Wrong turn</h1>
        <p className="mt-3">There’s no page at this address.</p>
        <Link href="/" className={buttonStyle("sign", "mt-6 w-full")}>Back to the map</Link>
      </div>
    </main>
  );
}
