import { formatPrice, splitPrice } from "@/lib/price";

/** Price in pump-sign style, with the tenth of a cent raised. Size comes from the parent's font size. */
export function Price({ mills, className = "" }: { mills: number; className?: string }) {
  const { main, tenth } = splitPrice(mills);
  return (
    <span className={`font-sign whitespace-nowrap leading-none font-bold tabular-nums ${className}`}>
      <span aria-hidden="true">
        {main}
        {tenth && <span className="ml-[0.04em] inline-block align-[0.62em] text-[0.48em] leading-none">{tenth}</span>}
      </span>
      <span className="sr-only">{formatPrice(mills)} per gallon</span>
    </span>
  );
}
