"use client";
import dynamic from "next/dynamic";
import { useVisitor } from "@/components/site/entry";
import { Site } from "@/components/site/site";

const Dashboard = dynamic(() => import("./dashboard-home"));

export default function Home() {
  const visitor = useVisitor();
  return visitor ? <Site page="home" /> : <Dashboard />;
}
