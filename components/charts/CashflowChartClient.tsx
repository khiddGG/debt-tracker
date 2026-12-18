"use client";
import dynamic from "next/dynamic";
import type { CashflowPoint } from "./CashflowChart";

const CashflowChart = dynamic(() => import("./CashflowChart"), {
  ssr: false,
  loading: () => <div className="chart-loading">Preparing chart...</div>,
});

export function CashflowChartClient({ data }: { data: CashflowPoint[] }) {
  if (!data || data.length === 0) {
    return <div className="chart-empty">No income, expense, or payment records in the selected period.</div>;
  }
  return <CashflowChart data={data} />;
}
