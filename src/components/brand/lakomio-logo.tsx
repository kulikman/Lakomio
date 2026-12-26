import Image from "next/image";
import Link from "next/link";

interface LakomioLogoProps {
  compact?: boolean;
  className?: string;
}

export function LakomioMark({ className = "size-9" }: { className?: string }): React.ReactElement {
  return (
    <Image
      src="/brand/lakomio-mark.svg"
      width={100}
      height={123}
      alt="Lakomio"
      className={`object-contain ${className}`}
    />
  );
}

export function LakomioLogo({
  compact = false,
  className = "",
}: LakomioLogoProps): React.ReactElement {
  return (
    <Link
      href="/"
      aria-label="Lakomio — главная"
      className={`inline-flex min-h-11 shrink-0 items-center ${className}`}
    >
      {compact ? (
        <LakomioMark />
      ) : (
        <Image
          src="/brand/lakomio-logo.svg"
          className="h-auto w-30 sm:w-36"
          width={144}
          height={54}
          alt="Lakomio"
          priority
        />
      )}
    </Link>
  );
}
