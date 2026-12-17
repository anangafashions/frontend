import type { Metadata } from "next";
import AnangaHeader from "@/components/AnangaHeader";
import AnangaPedestalStudio from "@/components/pedestal-studio/AnangaPedestalStudio";

export const metadata: Metadata = {
  title: "T-Shirt Studio | ANANGA",
  description:
    "Explore ANANGA T-Shirts in Regular and Slim Fit with S3 product imagery, live stock-based sizes, and 360° glass pedestal view.",
};

export default function TShirtStudioPage() {
  return (
    <>
      <AnangaHeader />
      <AnangaPedestalStudio category="t-shirts" />
    </>
  );
}
