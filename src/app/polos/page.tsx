import type { Metadata } from "next";
import AnangaHeader from "@/components/AnangaHeader";
import AnangaPedestalStudio from "@/components/pedestal-studio/AnangaPedestalStudio";

export const metadata: Metadata = {
  title: "Polo Studio | ANANGA",
  description:
    "Explore ANANGA Polo T-Shirts with S3 product imagery, live stock-based sizes, and interactive showroom view.",
};

export default function PoloStudioPage() {
  return (
    <>
      <AnangaHeader />
      <AnangaPedestalStudio category="polos" />
    </>
  );
}
