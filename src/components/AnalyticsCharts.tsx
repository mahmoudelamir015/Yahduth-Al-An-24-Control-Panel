"use client";

import { Bar, BarChart, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type DailyPoint = { date: string; views: number };
type CategoryPoint = { name: string; value: number };
type TrafficSource = { source: string; views: number };
const colors = ["#b91c1c", "#ea580c", "#ca8a04", "#0891b2", "#7c3aed", "#059669", "#475569"];

export function AnalyticsCharts({ dailyViews, categories, trafficSources }: { dailyViews: DailyPoint[]; categories: CategoryPoint[]; trafficSources: TrafficSource[] }) {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.85fr)]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-slate-900">الزيارات خلال آخر 7 أيام</h2>
        <div className="mt-5 h-72" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dailyViews} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
              <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
              <Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0" }} formatter={(value) => [value, "زيارة"]} />
              <Line type="monotone" dataKey="views" stroke="#b91c1c" strokeWidth={3} dot={{ r: 3, fill: "#b91c1c" }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
        <h2 className="font-bold text-slate-900">مصادر الزيارات</h2>
        {trafficSources.length > 0 ? <div className="mt-5 h-72" dir="ltr"><ResponsiveContainer width="100%" height="100%"><BarChart data={trafficSources} margin={{ top: 8, right: 8, left: -22, bottom: 8 }}><XAxis dataKey="source" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} /><Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0" }} formatter={(value) => [value, "زيارة"]} /><Bar dataKey="views" fill="#0891b2" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <p className="mt-8 text-sm text-slate-500">لا توجد زيارات مسجلة حتى الآن.</p>}
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-slate-900">توزيع المقالات على الأقسام</h2>
        {categories.length > 0 ? <div className="mt-5 h-72" dir="ltr"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categories} dataKey="value" nameKey="name" innerRadius={58} outerRadius={92} paddingAngle={3}>{categories.map((category, index) => <Cell key={category.name} fill={colors[index % colors.length]} />)}</Pie><Tooltip formatter={(value, _name, item) => [value, item.payload.name]} /></PieChart></ResponsiveContainer></div> : <p className="mt-8 text-sm text-slate-500">لا توجد أقسام بعد.</p>}
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-slate-600">{categories.map((category, index) => <span key={category.name} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colors[index % colors.length] }} />{category.name} ({category.value})</span>)}</div>
      </section>
    </div>
  );
}
