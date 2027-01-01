"use client";
import { useSearchParams } from "next/navigation";
import { VIEWS } from "@/components/app-nav";
import { GasApp } from "@/components/gas-app";

export function StaticApp() {
  const params = useSearchParams();
  return (
    <GasApp
      mode="demo"
      usingMockServer={false}
      mapConfig={{ kind: "open" }}
      initialView={VIEWS.find((v) => v === params.get("view")) ?? "map"}
      startAdding={params.get("add") === "1"}
    />
  );
}
