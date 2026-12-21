import { PAYMENT_CONFIG } from "@/lib/config";
import { formatAmountINR } from "@/lib/upi";

type Props = {
  /** Larger display for banner / fee panels */
  size?: "sm" | "md" | "lg";
  className?: string;
  /** Force early-bird presentation even before pricing sync */
  showEarlyBird?: boolean;
};

/**
 * Regular fee struck through → early-bird fee, with small “early birds only” note.
 * Falls back to the plain regular fee when there is no early-bird discount.
 */
export default function EarlyBirdFeeLabel({
  size = "md",
  className = "",
  showEarlyBird = true,
}: Props) {
  const regular = formatAmountINR(PAYMENT_CONFIG.AMOUNT);
  const early = formatAmountINR(PAYMENT_CONFIG.EARLY_BIRD_AMOUNT);
  const hasEarlyDiscount =
    PAYMENT_CONFIG.EARLY_BIRD_AMOUNT < PAYMENT_CONFIG.AMOUNT;

  if (!showEarlyBird || !hasEarlyDiscount) {
    return (
      <span className={className}>
        <span
          className={
            size === "lg"
              ? "font-display text-3xl font-extrabold text-white"
              : size === "sm"
                ? "font-semibold text-white"
                : "font-display text-2xl font-extrabold text-white"
          }
        >
          {regular}
        </span>
      </span>
    );
  }

  const earlyClass =
    size === "lg"
      ? "font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl"
      : size === "sm"
        ? "text-base font-bold text-white"
        : "font-display text-2xl font-extrabold tracking-tight text-white";

  const struckClass =
    size === "lg"
      ? "text-lg text-white/40 line-through sm:text-xl"
      : size === "sm"
        ? "text-sm text-white/40 line-through"
        : "text-base text-white/40 line-through";

  return (
    <span className={`inline-flex flex-col items-center ${className}`}>
      <span className="inline-flex items-baseline gap-2.5">
        <span className={struckClass}>{regular}</span>
        <span className={earlyClass}>{early}</span>
      </span>
      <span className="mt-1 text-[11px] font-medium leading-snug text-white/45">
        Only for early birds
      </span>
    </span>
  );
}
