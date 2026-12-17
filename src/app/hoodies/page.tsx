import type { Metadata } from "next";
import AnangaHeader from "@/components/AnangaHeader";
import AnangaPedestalStudio from "@/components/pedestal-studio/AnangaPedestalStudio";

export const metadata: Metadata = {
  title: "Hoodie Studio | ANANGA",
  description:
    "Explore ANANGA Hoodies in Regular and Slim Fit with S3 product imagery, live stock-based sizes, and interactive showroom view.",
};

export default function HoodieStudioPage() {
  return (
    <>
      <AnangaHeader />
      <AnangaPedestalStudio category="hoodies" />
    </>
  );
}
