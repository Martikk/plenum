import { useState } from "react";
import { Pause, Play } from "lucide-react";
import brand from "@/lib/brand.json";
import styles from "./job-flow.module.css";

const paths = [
  "M6 20 C 90 20 120 48 192 48",
  "M6 60 H192",
  "M6 100 C 90 100 120 72 192 72",
  "M240 60 H354",
];

export function JobFlow() {
  const [paused, setPaused] = useState(false);
  return (
    <div className={styles.flow} data-paused={paused}>
      <svg viewBox="0 0 360 120" aria-hidden="true">
        <g fill="none" strokeLinecap="round" strokeWidth="8">
          {paths.map((d, i) => (
            <g key={d}>
              <path d={d} stroke="currentColor" opacity={i === 3 ? .55 : .24} />
              <path d={d} pathLength="100" stroke={brand.colors[[2, 0, 1, 0][i]]}
                className={i === 3 ? styles.output : styles.input} />
            </g>
          ))}
        </g>
        <g transform="translate(216 60)">
          <rect x="-31" y="-31" width="62" height="62" rx="17" fill="none"
            stroke={brand.colors[1]} strokeWidth="2" className={styles.halo} />
          <rect x="-28" y="-28" width="56" height="56" rx="14" fill={brand.background} />
          <g className={styles.rotor}>
            <g transform="scale(1.75) translate(-16 -16)">
              {brand.colors.map((fill, i) => (
                <path key={fill} fill={fill} d={brand.blade} transform={`rotate(${i * 90} 16 16)`} />
              ))}
            </g>
          </g>
        </g>
      </svg>
      <button type="button" className={styles.control} onClick={() => setPaused(!paused)}
        aria-label={paused ? "Play flow animation" : "Pause flow animation"}>
        {paused ? <Play size={15} /> : <Pause size={15} />}
      </button>
    </div>
  );
}
