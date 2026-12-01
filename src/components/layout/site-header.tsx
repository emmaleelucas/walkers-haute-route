import Link from "next/link";
import { UnitsToggle } from "@/components/units/units-toggle";
import { PAGES } from "@/lib/paths";

// Full width: the title flush left, the units switch flush right.
export function SiteHeader({ title }: { title: string }) {
  return (
    <header className="border-b bg-background">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        <Link href={PAGES.explore} className="font-heading text-xl font-medium tracking-tight whitespace-nowrap">
          {title}
        </Link>
        <UnitsToggle />
      </div>
    </header>
  );
}
