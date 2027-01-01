import { connection } from "next/server";
import { GasApp } from "@/components/gas-app";
import { getMapConfig, getMode, usesMockServer } from "@/server/config";

export default async function Page() {
  await connection(); // read the mode per request, not at build time
  return <GasApp mode={getMode()} usingMockServer={usesMockServer()} mapConfig={getMapConfig()} />;
}
