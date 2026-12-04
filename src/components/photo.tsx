import credits from "@/lib/photo-credits.json";
import { cn } from "@/lib/utils";

/** Freely licensed photos from Wikimedia Commons (fetched by scripts/fetch-photos.mjs), credited on the About page. */
export type PhotoCredit = { src: string; artist: string; license: string; licenseUrl: string; source: string };
export const PHOTOS = credits as Record<string, PhotoCredit>;
export const photo = (key: string): PhotoCredit | undefined => PHOTOS[key];

/** The venue photo for the programme's location (preview data: Barcelona; CHI 2027: Pittsburgh). */
export const venueKey = (location: string) => (/barcelona/i.test(location) ? "venue-barcelona" : "venue-pittsburgh");
export const cityKey = (location: string) => (/barcelona/i.test(location) ? "city-barcelona" : "city-pittsburgh");

/**
 * A photo, lazy-loaded. Credits (photographer, licence, source) are listed together on the About page and linked from
 * the footer: most of these are CC BY / BY-SA, which require attribution but allow it in a credits list.
 */
export function Photo({ id, alt, className, imgClassName, eager }: { id: string; alt: string; className?: string; imgClassName?: string; eager?: boolean }) {
  const p = PHOTOS[id];
  if (!p) return null;
  return (
    <figure className={cn("overflow-hidden", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static local files, no next/image in this project */}
      <img src={p.src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" className={cn("block w-full object-cover", imgClassName)} />
    </figure>
  );
}

/** A wide photo under a page title. Loaded right away (it is at the top of the page). */
export function PageBanner({ id, alt, focus = "center" }: { id: string; alt: string; focus?: "center" | "top" | "upper" }) {
  // focus: which part of the photo stays visible when the wide banner crops it (e.g. faces near the top)
  const pos = { center: "object-center", top: "object-top", upper: "object-[50%_25%]" }[focus];
  return (
    <div data-ui="page-banner">
      <Photo id={id} alt={alt} eager className="-mt-2 mb-8 rounded-xl border bg-card" imgClassName={`aspect-[2/1] sm:aspect-[3/1] lg:aspect-[4/1] ${pos}`} />
    </div>
  );
}
