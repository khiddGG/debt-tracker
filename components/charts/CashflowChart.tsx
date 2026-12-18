"use client";
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export type CashflowPoint = {
  month: string;
  income: number;
  expenses: number;
  debtPayments: number;
};

export default function CashflowChart({ data }: { data: CashflowPoint[] }) {
  const chartData = {
    labels: data.map((item) => item.month),
    datasets: [
      {
        label: "Income",
        data: data.map((item) => Number(item.income)),
        backgroundColor: "#276B50",
        borderRadius: 4,
        maxBarThickness: 22,
      },
      {
        label: "Expenses",
        data: data.map((item) => Number(item.expenses)),
        backgroundColor: "#B74747",
        borderRadius: 4,
        maxBarThickness: 22,
      },
      {
        label: "Debt payments",
        data: data.map((item) => Number(item.debtPayments)),
        backgroundColor: "#B78129",
        borderRadius: 4,
        maxBarThickness: 22,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index" as const, intersect: false },
    plugins: {
      legend: {
        position: "bottom" as const,
        labels: { boxWidth: 8, boxHeight: 8, usePointStyle: false, color: "#707A74", font: { size: 11 } },
      },
      tooltip: {
        callbacks: {
          label: (context: any) => `${context.dataset.label}: PHP ${Number(context.parsed.y).toLocaleString("en-PH", { minimumFractionDigits: 2 })}`,
        },
      },
    },
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: { color: "#707A74", font: { size: 11 } } },
      y: {
        beginAtZero: true,
        grid: { color: "#EEF1EE" },
        border: { display: false },
        ticks: {
          color: "#707A74",
          font: { size: 11 },
          callback: (value: any) => `PHP ${Number(value).toLocaleString("en-PH", { maximumFractionDigits: 0 })}`,
        },
      },
    },
  };

  return (
    <div>
      <div className="chart-container"><Bar data={chartData} options={options} /></div>
      <div className="legend-note">
        <span className="legend-item"><span className="legend-swatch upcoming" />Income</span>
        <span className="legend-item"><span className="legend-swatch overdue" />Expenses</span>
        <span className="legend-item"><span className="legend-swatch due_today" />Debt payments</span>
      </div>
    </div>
  );
}
