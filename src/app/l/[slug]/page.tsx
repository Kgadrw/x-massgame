import { notFound } from "next/navigation";
import { SpinApp } from "@/components/SpinApp";
import { getLocationBySlug } from "@/lib/location";

/** Location games need request-time DB lookups; allow blocking prerender. */
export const instant = false;

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const location = await getLocationBySlug(slug);
  if (!location) {
    return { title: "Location not found" };
  }
  return {
    title: `${location.name} — ${location.headline}`,
    description: location.subheadline,
  };
}

export default async function LocationGamePage({ params }: Props) {
  const { slug } = await params;
  const location = await getLocationBySlug(slug);
  if (!location || !location.active) notFound();

  return <SpinApp locationSlug={location.slug} />;
}
