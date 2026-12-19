import Image from "next/image";

export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading FinGuard AI"
      className="flex min-h-screen flex-col items-center justify-center bg-white px-4"
    >
      <div className="relative flex items-center justify-center">
        <span className="absolute h-16 w-16 animate-ping rounded-full bg-[#00B44C]/15" />
        <Image
          src="/finguard-logo.png"
          alt="FinGuard AI"
          width={48}
          height={48}
          unoptimized
          priority
          className="relative object-contain"
        />
      </div>
      <p className="mt-4 text-sm font-semibold tracking-tight text-[#041335]">
        FinGuard AI
      </p>
      <p className="mt-1 text-xs text-[#64748B]">
        Verifying deterministic financial guardrails...
      </p>
    </div>
  );
}
