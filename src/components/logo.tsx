import brand from "@/lib/brand.json";

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <rect width="32" height="32" rx="8" fill={brand.background} />
      {brand.paths.map(({ fill, d }, i) => (
        <path key={i} d={d} fill={fill} />
      ))}
    </svg>
  );
}
