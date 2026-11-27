import Image from "next/image";

export default function HeroWaves() {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] overflow-hidden"
      aria-hidden
    >
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
      <div className="animate-wave absolute inset-x-[-8%] bottom-[-6%] h-full">
        <Image
          src="/hero-glow-waves.png"
          alt=""
          fill
          priority
          className="object-cover object-bottom opacity-90"
          sizes="100vw"
        />
      </div>
      <div className="animate-wave-alt absolute inset-x-[-4%] bottom-[-10%] h-[90%] opacity-70 mix-blend-screen">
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
