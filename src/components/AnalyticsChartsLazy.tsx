"use client";

import dynamic from "next/dynamic";

type DailyPoint = { date: string; views: number };
type CategoryPoint = { name: string; value: number };
type TrafficSource = { source: string; views: number };

/**
 * تحميل Recharts عند الطلب فقط (client-side) — المكتبة ثقيلة (~100kB) ومش
 * محتاجينها في أول تحميل للوحة التحكم ولا في أي صفحة تانية.
 */
const AnalyticsChartsInner = dynamic(() => import("./AnalyticsCharts").then((mod) => mod.AnalyticsCharts), {
  ssr: false,
  loading: () => (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.85fr)]">
      <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  ),
});

export function AnalyticsChartsLazy({ dailyViews, categories, trafficSources }: { dailyViews: DailyPoint[]; categories: CategoryPoint[]; trafficSources: TrafficSource[] }) {
  return <AnalyticsChartsInner dailyViews={dailyViews} categories={categories} trafficSources={trafficSources} />;
}
