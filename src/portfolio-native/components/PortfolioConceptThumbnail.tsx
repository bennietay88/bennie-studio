import type { WorkSample } from "../../lib/unifiedPortfolioStudies";
import { isActiveDemo } from "../data/flagshipSelection";

type Props = { sample: WorkSample; loading?: "eager" | "lazy" };

export function PortfolioConceptThumbnail({ sample, loading = "lazy" }: Props) {
  const src = isActiveDemo(sample.id)
    ? `/images/portfolio/${sample.id}.webp`
    : `/portfolio-artwork/covers/${sample.id}-cover.webp`;
  return <img src={src} alt="" width={1240} height={775} loading={loading} decoding="async"/>;
}
