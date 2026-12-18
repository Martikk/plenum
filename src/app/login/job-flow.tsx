import { Building2, Wrench, CalendarCheck } from "lucide-react";
import styles from "./job-flow.module.css";

const entries = [
  {
    time: "08:00",
    task: "Rooftop unit repair",
    category: "Service",
    Icon: Wrench,
  },
  {
    time: "11:30",
    task: "Panel installation",
    category: "Project",
    Icon: Building2,
  },
  {
    time: "15:00",
    task: "Pump inspection",
    category: "Maintenance",
    Icon: CalendarCheck,
  },
];

export function JobFlow() {
  return (
    <div className={styles.schedule} aria-hidden="true">
      <div className={styles.heading}>
        Example schedule <span>3 visits</span>
      </div>
      {entries.map(({ time, task, category, Icon }) => (
        <div key={task} className={styles.visit}>
          <time>{time}</time>
          <Icon size={19} />
          <span>
            {task}
            <small>{category}</small>
          </span>
        </div>
      ))}
    </div>
  );
}
