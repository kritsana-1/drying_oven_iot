import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CloudSun,
  Droplets,
  Fan,
  Scale,
  Thermometer,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiRequest } from "../lib/api";
import type {
  DashboardNode,
  DashboardResponse,
  SensorMetric,
} from "../lib/dashboard";

const metricTabs: {
  key: SensorMetric;
  label: string;
  unit: string;
  domain: [number, number];
}[] = [
  { key: "temp_in", label: "อุณหภูมิในตู้", unit: "°C", domain: [0, 100] },
  { key: "temp_out", label: "อุณหภูมิภายนอก", unit: "°C", domain: [0, 60] },
  { key: "humidity", label: "ความชื้นสัมพัทธ์", unit: "%RH", domain: [0, 100] },
  { key: "weight", label: "น้ำหนักตัวอย่าง", unit: "g", domain: [0, 200] },
  { key: "fan_rpm", label: "รอบพัดลม", unit: "RPM", domain: [0, 2000] },
  { key: "energy_kwh", label: "พลังงานสะสม", unit: "kWh", domain: [0, 20] },
];

const metricIcons: Record<SensorMetric, ReactNode> = {
  temp_in: <Thermometer />,
  temp_out: <CloudSun />,
  humidity: <Droplets />,
  weight: <Scale />,
  fan_rpm: <Fan />,
  energy_kwh: <Zap />,
};

type ChartPoint = Record<string, string | number | null> & { time: string };

function readingValue(value: number | string | null | undefined, decimals: number) {
  const number = Number(value);
  return value == null || !Number.isFinite(number)
    ? "--"
    : number.toFixed(decimals);
}

function formattedTimestamp(value: string | null | undefined): string {
  if (!value) return "ยังไม่มีข้อมูล";
  const date = new Date(value.replace(" ", "T"));
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("th-TH", {
        dateStyle: "short",
        timeStyle: "medium",
      }).format(date);
}

function SensorMetricCard({
  metric,
  node,
}: {
  metric: SensorMetric;
  node: DashboardNode;
}) {
  const definition = metricTabs.find((item) => item.key === metric)!;
  const decimals =
    metric === "weight" ? 2 : metric === "energy_kwh" ? 3 : metric === "fan_rpm" ? 0 : 1;

  return (
    <div className="sensor-metric-card">
      <div className="sensor-metric-label">
        <span className="sensor-metric-icon">{metricIcons[metric]}</span>
        <span>{definition.label}</span>
      </div>
      <div className="sensor-metric-reading tabular-nums">
        {readingValue(node.latest_log?.[metric], decimals)}
        <span>{definition.unit}</span>
      </div>
    </div>
  );
}

function NodeCard({ node }: { node: DashboardNode }) {
  const online = node.status.toLowerCase() === "online";
  const ovenName = node.node_id.replace("NODE-", "OVEN-");
  return (
    <article className="node-card">
      <div className="node-card-header">
        <div>
          <div className="node-id">{ovenName}</div>
          <h2>{node.node_name}</h2>
          <p className="node-position">{node.position}</p>
        </div>
        <span className={`status-pill ${online ? "is-online" : ""}`}>
          {online ? <Wifi size={14} /> : <WifiOff size={14} />}
          {online ? "เชื่อมต่อเครือข่าย" : "ขาดการเชื่อมต่อ"}
        </span>
      </div>
      <div className="metric-grid">
        {metricTabs.map((metric) => (
          <SensorMetricCard key={metric.key} metric={metric.key} node={node} />
        ))}
      </div>
      <p className="node-last-seen tabular-nums">
        <Wifi size={14} /> ข้อมูลล่าสุด {formattedTimestamp(node.last_seen)}
      </p>
    </article>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  unit,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
  unit: string;
}) {
  if (!active || !payload?.length) return null;
  const decimals = unit === "kWh" ? 3 : unit === "g" ? 2 : unit === "RPM" ? 0 : 1;

  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip-time tabular-nums">{label}</p>
      {payload.map((entry) => (
        <div className="chart-tooltip-row" key={entry.name}>
          <span>
            <i style={{ backgroundColor: entry.color }} />
            {entry.name}
          </span>
          <strong className="tabular-nums">
            {readingValue(entry.value, decimals)} {unit}
          </strong>
        </div>
      ))}
    </div>
  );
}

function makeChartData(data: DashboardResponse | null): ChartPoint[] {
  const points = new Map<string, ChartPoint>();
  for (const log of data?.chartLogs ?? []) {
    const time = log.recorded_at.slice(11, 19) || log.recorded_at;
    const point: ChartPoint = points.get(log.recorded_at) ?? { time };
    const nodeNumber = log.node_id === "NODE-01" ? "node1" : "node2";
    for (const metric of metricTabs) {
      const value = log[metric.key];
      point[`${nodeNumber}_${metric.key}`] =
        value == null || !Number.isFinite(Number(value)) ? null : Number(value);
    }
    points.set(log.recorded_at, point);
  }
  return [...points.values()];
}

function DashboardPage() {
  const [selectedMetric, setSelectedMetric] = useState<SensorMetric>("temp_in");
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [error, setError] = useState("");
  const activeMetric = metricTabs.find((item) => item.key === selectedMetric)!;
  const chartData = useMemo(() => makeChartData(data), [data]);

  const loadDashboard = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await apiRequest<DashboardResponse>("/dashboard/realtime", { signal });
      setData(result);
      setError("");
    } catch (requestError) {
      if (requestError instanceof Error && requestError.name === "AbortError") return;
      setError(requestError instanceof Error ? requestError.message : "โหลดข้อมูลไม่สำเร็จ");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const initialLoadTimer = window.setTimeout(
      () => void loadDashboard(controller.signal),
      0,
    );
    const intervalId = window.setInterval(() => {
      void loadDashboard(controller.signal);
    }, 60_000);
    return () => {
      controller.abort();
      window.clearTimeout(initialLoadTimer);
      window.clearInterval(intervalId);
    };
  }, [loadDashboard]);

  const batch = data?.batch;
  const progress = data?.progress_percent;
  return (
    <>
      <main className="dashboard-shell">
        {error && <div className="management-alert is-error" role="alert">{error}</div>}
        <section className="batch-banner" aria-labelledby="batch-title">
          <div className="batch-main">
            <div className="batch-title-block">
              <p className="batch-eyebrow">รอบการอบแห้งปัจจุบัน</p>
              <h1 id="batch-title">{batch?.material_name ?? "ยังไม่มีรอบการอบ"}</h1>
              <p className="batch-start tabular-nums">
                {batch ? `เริ่มเมื่อ ${formattedTimestamp(batch.start_time)}` : "เริ่มรอบการอบได้จากเมนูผู้ดูแลระบบ"}
              </p>
            </div>
            <div className="progress-summary">
              <div className="progress-number tabular-nums">
                {progress == null ? "--" : Math.round(progress)}<span>{progress == null ? "" : "%"}</span>
              </div>
              <p>ความคืบหน้า</p>
            </div>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="ความคืบหน้าการอบแห้ง"
            aria-valuenow={progress ?? 0}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-fill" style={{ width: `${progress ?? 0}%` }} />
          </div>
          <div className="batch-metrics">
            <div>
              <span>น้ำหนักเริ่มต้น</span>
              <strong className="tabular-nums">{readingValue(batch?.initial_weight, 1)} <small>g</small></strong>
            </div>
            <div>
              <span>น้ำหนักเป้าหมาย</span>
              <strong className="tabular-nums">{readingValue(batch?.target_weight, 1)} <small>g</small></strong>
            </div>
            <div>
              <span>ความชื้นต่ำสุด</span>
              <strong className="tabular-nums">{readingValue(batch?.target_humidity_min, 1)} <small>%RH</small></strong>
            </div>
            <div>
              <span>ความชื้นสูงสุด</span>
              <strong className="tabular-nums">{readingValue(batch?.target_humidity_max, 1)} <small>%RH</small></strong>
            </div>
          </div>
        </section>

        <section className="node-grid" aria-label="สถานะอุปกรณ์ IoT">
          {(data?.nodes ?? []).map((node) => <NodeCard key={node.node_id} node={node} />)}
        </section>

        <section className="chart-card" aria-labelledby="chart-title">
          <div className="chart-heading">
            <h2 id="chart-title">กราฟแนวโน้มและเปรียบเทียบ 2 ชุดอุปกรณ์</h2>
            <span>{batch ? `รอบ: ${batch.material_name}` : "ยังไม่มีข้อมูลรอบการอบ"}</span>
          </div>
          <div className="metric-tabs" aria-label="เลือกข้อมูลกราฟ">
            {metricTabs.map((metric) => (
              <button
                key={metric.key}
                type="button"
                aria-pressed={selectedMetric === metric.key}
                className={`metric-tab ${selectedMetric === metric.key ? "active" : ""}`}
                onClick={() => setSelectedMetric(metric.key)}
              >
                {metric.label}
              </button>
            ))}
          </div>
          <p className="chart-unit-label">{activeMetric.label} ({activeMetric.unit})</p>
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                <XAxis
                  dataKey="time"
                  tick={{ fontSize: 11, fill: "#78716C" }}
                  axisLine={{ stroke: "#D6D3D1" }}
                  tickLine={false}
                  tickMargin={10}
                />
                <YAxis
                  domain={activeMetric.domain}
                  tickFormatter={(value: number) => `${value}${activeMetric.unit}`}
                  tick={{ fontSize: 11, fill: "#78716C" }}
                  axisLine={{ stroke: "#D6D3D1" }}
                  tickLine={false}
                  width={72}
                />
                <Tooltip content={<ChartTooltip unit={activeMetric.unit} />} />
                <Line
                  type="monotone"
                  dataKey={`node1_${selectedMetric}`}
                  name="ชุดอุปกรณ์ที่ 1"
                  stroke="#D94E28"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey={`node2_${selectedMetric}`}
                  name="ชุดอุปกรณ์ที่ 2"
                  stroke="#16877D"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-legend">
            <span className="legend-node-one"><i />ชุดอุปกรณ์ที่ 1</span>
            <span className="legend-node-two"><i />ชุดอุปกรณ์ที่ 2</span>
          </div>
        </section>
      </main>
      <footer className="page-footer">
        โครงงานวิทยาการคอมพิวเตอร์ มหาวิทยาลัยราชภัฏเลย • ข้อมูลอัปเดตทุก 1 นาที
      </footer>
    </>
  );
}

export default DashboardPage;
