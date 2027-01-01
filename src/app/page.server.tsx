import { connection } from "next/server";
import { VIEWS } from "@/components/app-nav";
import { GasApp } from "@/components/gas-app";
import { getMapConfig, getMode, usesMockServer } from "@/server/config";

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string; add?: string }> }) {
  await connection(); // read the mode per request, not at build time
  const { view, add } = await searchParams;
  return (
    <GasApp
      mode={getMode()}
      usingMockServer={usesMockServer()}
      mapConfig={getMapConfig()}
      initialView={VIEWS.find((v) => v === view) ?? "map"}
      startAdding={add === "1"}
    />
  );
}
