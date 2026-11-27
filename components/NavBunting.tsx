/** Decorative bunting under the nav — HackEPS party flags, SOC Arena colors */
export default function NavBunting() {
  const colors = ["#b24bff", "#e879f9", "#6a1b9a", "#f472b6", "#7c3aed", "#c084fc"];
  return (
    <div className="pointer-events-none relative z-20 -mt-1 flex justify-center overflow-hidden px-4" aria-hidden>
      <svg
        viewBox="0 0 360 28"
        className="h-6 w-full max-w-lg opacity-90"
        preserveAspectRatio="none"
      >
        <path
          d="M0 4 H360"
          stroke="rgba(178,75,255,0.35)"
          strokeWidth="1.5"
          fill="none"
        />
        {colors.map((c, i) => {
          const x = 24 + i * 52;
          return (
            <path
              key={c + i}
              d={`M${x} 4 L${x + 18} 4 L${x + 9} 22 Z`}
              fill={c}
              opacity={0.85}
            />
          );
        })}
      </svg>
    </div>
  );
}
