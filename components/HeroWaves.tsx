import Image from "next/image";

/**
 * Hero bottom waves — lighter 2D drift on mobile so animation stays smooth;
 * fuller 3D drift on larger screens.
 */
export default function HeroWaves() {
  return (
    <div
      className="hero-waves pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[45%] overflow-hidden sm:h-[52%] md:h-[58%]"
      aria-hidden
    >
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />

      <div className="hero-waves__layer hero-waves__layer--a absolute inset-x-[-12%] bottom-[-8%] h-full sm:inset-x-[-8%] sm:bottom-[-6%]">
        <Image
          src="/hero-glow-waves.png"
          alt=""
          fill
          priority
          className="object-cover object-bottom opacity-80 sm:opacity-90"
          sizes="100vw"
        />
      </div>

      <div className="hero-waves__layer hero-waves__layer--b absolute inset-x-[-10%] bottom-[-12%] h-[92%] opacity-55 mix-blend-screen sm:inset-x-[-4%] sm:bottom-[-10%] sm:h-[90%] sm:opacity-70">
        <Image
          src="/hero-glow-waves.png"
          alt=""
          fill
          className="object-cover object-bottom scale-x-[-1]"
          sizes="100vw"
        />
      </div>
    </div>
  );
}
