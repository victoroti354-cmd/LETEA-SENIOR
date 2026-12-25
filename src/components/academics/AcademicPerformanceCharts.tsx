'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type SubjectPoint = { name: string; average: number; assessed: number };
type GroupPoint = { name: string; average: number; assessed: number; registered: number };
type BandPoint = { label: string; count: number; percent: number };
type TrendPoint = { period: string; average: number; assessed: number };

function ChartPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
    <h2 className="font-bold text-slate-900">{title}</h2>
    <div className="mt-4 h-64">{children}</div>
  </section>;
}

export default function AcademicPerformanceCharts({
  subjectData,
  groupData,
  bandData,
  trendData,
  trendLabel,
}: {
  subjectData: SubjectPoint[];
  groupData: GroupPoint[];
  bandData: BandPoint[];
  trendData: TrendPoint[];
  trendLabel: string;
}) {
  const axis = { fill: '#64748B', fontSize: 11 };
  const empty = <div className="grid h-full place-items-center text-center text-sm text-slate-500">Not enough published records for this chart.</div>;

  return <section aria-label="Academic performance charts" className="grid gap-4 xl:grid-cols-2 print:grid-cols-2">
    <ChartPanel title="Subject comparison · mean normalized score">
      {subjectData.length ? <ResponsiveContainer width="100%" height="100%">
        <BarChart data={subjectData} margin={{ top: 8, right: 12, left: -18, bottom: 34 }}>
          <CartesianGrid stroke="#E8EDF1" vertical={false} />
          <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} height={58} tick={axis} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} unit="%" tick={axis} axisLine={false} tickLine={false} />
          <Tooltip formatter={(value, _name, item) => [`${Number(value).toFixed(1)}% · ${item.payload.assessed} assessed`, 'Mean']} />
          <Bar dataKey="average" name="Mean" fill="#1D4563" radius={[5, 5, 0, 0]} />
        </BarChart>
      </ResponsiveContainer> : empty}
    </ChartPanel>

    <ChartPanel title="Grade / stream comparison">
      {groupData.length ? <ResponsiveContainer width="100%" height="100%">
        <BarChart data={groupData} margin={{ top: 8, right: 12, left: -18, bottom: 34 }}>
          <CartesianGrid stroke="#E8EDF1" vertical={false} />
          <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} height={58} tick={axis} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} unit="%" tick={axis} axisLine={false} tickLine={false} />
          <Tooltip formatter={(value, _name, item) => [
            `${Number(value).toFixed(1)}% · ${item.payload.assessed} assessed / ${item.payload.registered} registered`,
            'Mean',
          ]} />
          <Bar dataKey="average" name="Mean" fill="#B7791F" radius={[5, 5, 0, 0]} />
        </BarChart>
      </ResponsiveContainer> : empty}
    </ChartPanel>

    <ChartPanel title="Configured performance-band distribution">
      {bandData.length ? <ResponsiveContainer width="100%" height="100%">
        <BarChart data={bandData} margin={{ top: 8, right: 12, left: -18, bottom: 10 }}>
          <CartesianGrid stroke="#E8EDF1" vertical={false} />
          <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={axis} axisLine={false} tickLine={false} />
          <Tooltip formatter={(value, _name, item) => [
            `${value} learner-subject results · ${item.payload.percent.toFixed(1)}%`,
            'Count',
          ]} />
          <Bar dataKey="count" name="Learner-subject results" fill="#2F855A" radius={[5, 5, 0, 0]} />
        </BarChart>
      </ResponsiveContainer> : empty}
    </ChartPanel>

    <ChartPanel title={trendLabel}>
      {trendData.length > 1 ? <ResponsiveContainer width="100%" height="100%">
        <LineChart data={trendData} margin={{ top: 8, right: 12, left: -18, bottom: 30 }}>
          <CartesianGrid stroke="#E8EDF1" vertical={false} />
          <XAxis dataKey="period" angle={-20} textAnchor="end" interval={0} height={52} tick={axis} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} unit="%" tick={axis} axisLine={false} tickLine={false} />
          <Tooltip formatter={(value, _name, item) => [`${Number(value).toFixed(1)}% · ${item.payload.assessed} assessed`, 'Mean']} />
          <Line type="monotone" dataKey="average" name="Mean" stroke="#1D4563" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
        </LineChart>
      </ResponsiveContainer> : empty}
    </ChartPanel>
  </section>;
}
