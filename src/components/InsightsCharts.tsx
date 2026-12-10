"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Analytics = {
  series: {
    days: string[];
    registrations: number[];
    spins: number[];
    wins: number[];
    pageViews: number[];
  };
  hourlySpins: { hour: number; spins: number }[];
  topSegments: { segmentKey: string; count: number }[];
  prizeWins: { name: string; count: number }[];
  engagement: { oneSpin: number; twoSpins: number; moreSpins: number };
  eventCounts: { name: string; count: number }[];
  outcomes: { wins: number; losses: number };
  rates: {
    winRate: number;
    consentRate: number;
    registerFromView: number | null;
    spinFromRegister: number | null;
  };
  funnel: {
    pageViews: number;
    registerOpens: number;
    registrations: number;
    spins: number;
    wins: number;
    adViews: number;
    discoverViews: number;
    whatsappClicks: number;
  };
};

const COLORS = {
  blue: "#2f6fed",
  purple: "#5b4cdb",
  green: "#0f9d58",
  orange: "#e37400",
  brown: "#a05a2c",
  red: "#c41e3a",
  teal: "#0891b2",
  gray: "#6e6e73",
};

const PIE_COLORS = [
  COLORS.green,
  COLORS.red,
  COLORS.blue,
  COLORS.orange,
  COLORS.purple,
  COLORS.brown,
  COLORS.teal,
];

function shortDay(iso: string) {
  const parts = iso.split("-");
  return parts.length === 3 ? `${parts[1]}/${parts[2]}` : iso;
}

function ChartCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="chart-card">
      <h3>{title}</h3>
      <div className="chart-frame">{children}</div>
    </div>
  );
}

export function InsightsCharts({ analytics }: { analytics: Analytics }) {
  const daily = analytics.series.days.map((day, i) => ({
    day: shortDay(day),
    views: analytics.series.pageViews[i] || 0,
    regs: analytics.series.registrations[i] || 0,
    spins: analytics.series.spins[i] || 0,
    wins: analytics.series.wins[i] || 0,
  }));

  const hourly = analytics.hourlySpins.map((h) => ({
    hour: `${String(h.hour).padStart(2, "0")}`,
    spins: h.spins,
  }));

  const funnel = [
    { step: "Views", count: analytics.funnel.pageViews },
    { step: "Reg open", count: analytics.funnel.registerOpens },
    { step: "Registered", count: analytics.funnel.registrations },
    { step: "Spins", count: analytics.funnel.spins },
    { step: "Wins", count: analytics.funnel.wins },
    { step: "Ads", count: analytics.funnel.adViews },
    { step: "WA", count: analytics.funnel.whatsappClicks },
  ];

  const outcomes = [
    { name: "Wins", value: analytics.outcomes.wins },
    { name: "Losses", value: analytics.outcomes.losses },
  ].filter((d) => d.value > 0);

  const engagement = [
    { name: "1 spin", value: analytics.engagement.oneSpin },
    { name: "2 spins", value: analytics.engagement.twoSpins },
    { name: "3+ spins", value: analytics.engagement.moreSpins },
  ].filter((d) => d.value > 0);

  const segments = analytics.topSegments.map((s) => ({
    name: s.segmentKey.replace(/_/g, " "),
    hits: s.count,
  }));

  const events = analytics.eventCounts.slice(0, 8).map((e) => ({
    name: e.name.replace(/_/g, " "),
    count: e.count,
  }));

  const prizes = analytics.prizeWins.map((p) => ({
    name: p.name,
    count: p.count,
  }));

  const tooltipStyle = {
    borderRadius: 8,
    border: "1px solid rgba(0,0,0,0.08)",
    fontSize: 12,
  };

  const registerRatePct = Math.round(
    (analytics.rates.registerFromView ??
      (analytics.funnel.pageViews
        ? analytics.funnel.registrations / analytics.funnel.pageViews
        : 0)) * 100,
  );
  const winRatePct = Math.round(analytics.rates.winRate * 100);
  const repeatPlayers =
    analytics.engagement.twoSpins + analytics.engagement.moreSpins;
  const singlePlayers = analytics.engagement.oneSpin;
  const peakHour = [...analytics.hourlySpins].sort(
    (a, b) => b.spins - a.spins,
  )[0];

  const registerGauge = [
    {
      name: "Registration rate",
      value: Math.min(100, Math.max(0, registerRatePct)),
      fill: COLORS.purple,
    },
  ];
  const winGauge = [
    {
      name: "Win rate",
      value: Math.min(100, Math.max(0, winRatePct)),
      fill: COLORS.green,
    },
  ];

  const repeatCompare = [
    { name: "1 spin", players: singlePlayers },
    { name: "2+ spins", players: repeatPlayers },
  ];

  const topHours = [...analytics.hourlySpins]
    .filter((h) => h.spins > 0)
    .sort((a, b) => b.spins - a.spins)
    .slice(0, 6)
    .map((h) => ({
      hour: `${String(h.hour).padStart(2, "0")}:00`,
      spins: h.spins,
      peak: peakHour && h.hour === peakHour.hour,
    }));

  const viewsVsRegs = [
    { name: "Page views", count: analytics.funnel.pageViews },
    { name: "Registrations", count: analytics.funnel.registrations },
  ];

  const winsVsSpins = [
    { name: "Wins", count: analytics.outcomes.wins },
    { name: "Spins", count: analytics.outcomes.wins + analytics.outcomes.losses },
  ];

  return (
    <div className="charts-grid">
      <ChartCard title="Registration conversion (gauge)">
        <div className="gauge-wrap">
          <ResponsiveContainer width="100%" height={200}>
            <RadialBarChart
              cx="50%"
              cy="70%"
              innerRadius="70%"
              outerRadius="100%"
              barSize={18}
              data={registerGauge}
              startAngle={180}
              endAngle={0}
            >
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
              <RadialBar background dataKey="value" cornerRadius={10} />
              <Tooltip contentStyle={tooltipStyle} />
            </RadialBarChart>
          </ResponsiveContainer>
          <p className="gauge-value stat-spins">
            <strong>{registerRatePct}%</strong>
            <span>views → registration</span>
          </p>
        </div>
      </ChartCard>

      <ChartCard title="Views vs registrations (bar)">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={viewsVsRegs}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="count" radius={[6, 6, 0, 0]}>
              <Cell fill={COLORS.blue} />
              <Cell fill={COLORS.purple} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Win rate (gauge)">
        <div className="gauge-wrap">
          <ResponsiveContainer width="100%" height={200}>
            <RadialBarChart
              cx="50%"
              cy="70%"
              innerRadius="70%"
              outerRadius="100%"
              barSize={18}
              data={winGauge}
              startAngle={180}
              endAngle={0}
            >
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
              <RadialBar background dataKey="value" cornerRadius={10} />
              <Tooltip contentStyle={tooltipStyle} />
            </RadialBarChart>
          </ResponsiveContainer>
          <p className="gauge-value stat-winners">
            <strong>{winRatePct}%</strong>
            <span>
              {analytics.outcomes.wins} wins /{" "}
              {analytics.outcomes.wins + analytics.outcomes.losses} spins
            </span>
          </p>
        </div>
      </ChartCard>

      <ChartCard title="Wins vs total spins (bar)">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={winsVsSpins}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="count" radius={[6, 6, 0, 0]}>
              <Cell fill={COLORS.green} />
              <Cell fill={COLORS.orange} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Repeat players (bar)">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={repeatCompare}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="players" radius={[6, 6, 0, 0]}>
              <Cell fill={COLORS.gray} />
              <Cell fill={COLORS.teal} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <p className="chart-caption">
          <strong className="stat-today-spins">{repeatPlayers}</strong> players
          used more than one spin
        </p>
      </ChartCard>

      <ChartCard title="Busiest hours today (bar)">
        <ResponsiveContainer width="100%" height={220}>
          {topHours.length === 0 ? (
            <p className="chart-empty">No spins today yet.</p>
          ) : (
            <BarChart data={topHours}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
              <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="spins" radius={[6, 6, 0, 0]}>
                {topHours.map((row) => (
                  <Cell
                    key={row.hour}
                    fill={row.peak ? COLORS.red : COLORS.blue}
                  />
                ))}
              </Bar>
            </BarChart>
          )}
        </ResponsiveContainer>
        {peakHour && peakHour.spins > 0 ? (
          <p className="chart-caption">
            Peak{" "}
            <strong className="stat-pending">
              {String(peakHour.hour).padStart(2, "0")}:00
            </strong>{" "}
            with <strong>{peakHour.spins}</strong> spins (Kigali)
          </p>
        ) : null}
      </ChartCard>

      <ChartCard title="Daily activity (line)">
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={daily}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
            <XAxis dataKey="day" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend />
            <Line
              type="monotone"
              dataKey="views"
              stroke={COLORS.blue}
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="regs"
              stroke={COLORS.purple}
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="spins"
              stroke={COLORS.orange}
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="wins"
              stroke={COLORS.green}
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Daily volume (area)">
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={daily}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
            <XAxis dataKey="day" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend />
            <Area
              type="monotone"
              dataKey="spins"
              stackId="1"
              stroke={COLORS.orange}
              fill={COLORS.orange}
              fillOpacity={0.35}
            />
            <Area
              type="monotone"
              dataKey="wins"
              stackId="1"
              stroke={COLORS.green}
              fill={COLORS.green}
              fillOpacity={0.45}
            />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Conversion funnel (bar)">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={funnel} layout="vertical" margin={{ left: 16 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
            <YAxis
              type="category"
              dataKey="step"
              width={78}
              tick={{ fontSize: 11 }}
            />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="count" radius={[0, 6, 6, 0]}>
              {funnel.map((entry, i) => (
                <Cell
                  key={entry.step}
                  fill={PIE_COLORS[i % PIE_COLORS.length]}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Hourly spins today (bar)">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={hourly}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
            <XAxis dataKey="hour" tick={{ fontSize: 10 }} interval={1} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="spins" fill={COLORS.blue} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Outcomes (pie)">
        <ResponsiveContainer width="100%" height={260}>
          {outcomes.length === 0 ? (
            <p className="chart-empty">No spin outcomes yet.</p>
          ) : (
            <PieChart>
              <Pie
                data={outcomes}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={90}
                label
              >
                {outcomes.map((entry, i) => (
                  <Cell
                    key={entry.name}
                    fill={i === 0 ? COLORS.green : COLORS.red}
                  />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend />
            </PieChart>
          )}
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Player engagement (donut)">
        <ResponsiveContainer width="100%" height={260}>
          {engagement.length === 0 ? (
            <p className="chart-empty">No engagement data yet.</p>
          ) : (
            <PieChart>
              <Pie
                data={engagement}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={90}
                paddingAngle={3}
                label
              >
                {engagement.map((entry, i) => (
                  <Cell key={entry.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend />
            </PieChart>
          )}
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Top wheel landings (bar)">
        <ResponsiveContainer width="100%" height={260}>
          {segments.length === 0 ? (
            <p className="chart-empty">No landings yet.</p>
          ) : (
            <BarChart data={segments}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={60} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="hits" fill={COLORS.purple} radius={[4, 4, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Tracked events (bar)">
        <ResponsiveContainer width="100%" height={260}>
          {events.length === 0 ? (
            <p className="chart-empty">No client events yet.</p>
          ) : (
            <BarChart data={events} layout="vertical" margin={{ left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis
                type="category"
                dataKey="name"
                width={100}
                tick={{ fontSize: 10 }}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" fill={COLORS.teal} radius={[0, 6, 6, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </ChartCard>

      {prizes.length > 0 && (
        <ChartCard title="Prize wins (pie)">
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={prizes}
                dataKey="count"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={90}
                label
              >
                {prizes.map((entry, i) => (
                  <Cell
                    key={entry.name}
                    fill={PIE_COLORS[i % PIE_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      )}
    </div>
  );
}
