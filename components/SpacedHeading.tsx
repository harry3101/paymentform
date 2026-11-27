type Props = {
  text: string;
  accentWord?: string;
  className?: string;
  wrap?: "guillemets" | "colons" | "brackets" | "none";
};

function spaceOut(word: string) {
  return word.split("").join(" ");
}

export default function SpacedHeading({
  text,
  accentWord,
  className = "",
  wrap = "none",
}: Props) {
  const parts = text.split(" ");
  const content = parts.map((word, i) => {
    const isAccent =
      accentWord && word.toLowerCase() === accentWord.toLowerCase();
    return (
      <span key={`${word}-${i}`} className={isAccent ? "text-mist-400" : "text-white"}>
        {i > 0 ? " " : ""}
        {spaceOut(word)}
      </span>
    );
  });

  const open =
    wrap === "guillemets" ? "« " : wrap === "colons" ? ": : " : wrap === "brackets" ? "[ " : "";
  const close =
    wrap === "guillemets" ? " »" : wrap === "colons" ? " : :" : wrap === "brackets" ? " ]" : "";

  return (
    <h2
      className={`font-display text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl ${className}`}
    >
      {open ? <span className="text-mist-400">{open}</span> : null}
      {content}
      {close ? <span className="text-mist-400">{close}</span> : null}
    </h2>
  );
}
