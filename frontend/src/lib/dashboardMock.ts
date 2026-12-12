import type { SensorMetric } from "./dashboard";

export type MockReading = Record<SensorMetric, number>;

export interface MockNode {
  id: string;
  code: string;
  name: string;
  position: string;
  reading: MockReading;
}

export interface MockChartPoint {
  time: string;
  node1_temp_in: number;
  node2_temp_in: number;
  node1_temp_out: number;
  node2_temp_out: number;
  node1_humidity: number;
  node2_humidity: number;
  node1_weight: number;
  node2_weight: number;
  node1_fan_rpm: number;
  node2_fan_rpm: number;
  node1_energy_kwh: number;
  node2_energy_kwh: number;
}

export const mockNodes: MockNode[] = [
  {
    id: "NODE-01",
    code: "OVEN-01",
    name: "ชุดอุปกรณ์ที่ 1",
    position: "ชั้นบนด้านซ้าย",
    reading: {
      temp_in: 54.6,
      temp_out: 31.6,
      humidity: 39.8,
      weight: 110.4,
      fan_rpm: 1403,
      energy_kwh: 10.792,
    },
  },
  {
    id: "NODE-02",
    code: "OVEN-02",
    name: "ชุดอุปกรณ์ที่ 2",
    position: "ชั้นล่างด้านขวา",
    reading: {
      temp_in: 53.4,
      temp_out: 31.6,
      humidity: 41.8,
      weight: 113.4,
      fan_rpm: 1373,
      energy_kwh: 10.792,
    },
  },
];

export const mockChartData: MockChartPoint[] = [
  { time: "13:46", node1_temp_in: 57.1, node2_temp_in: 55.9, node1_temp_out: 31.2, node2_temp_out: 31.2, node1_humidity: 44.5, node2_humidity: 46.2, node1_weight: 145, node2_weight: 146.5, node1_fan_rpm: 1410, node2_fan_rpm: 1380, node1_energy_kwh: 10.12, node2_energy_kwh: 10.12 },
  { time: "13:51", node1_temp_in: 56.8, node2_temp_in: 55.6, node1_temp_out: 31.25, node2_temp_out: 31.25, node1_humidity: 44.0, node2_humidity: 45.7, node1_weight: 141.2, node2_weight: 143.1, node1_fan_rpm: 1409, node2_fan_rpm: 1379, node1_energy_kwh: 10.19, node2_energy_kwh: 10.19 },
  { time: "13:56", node1_temp_in: 56.4, node2_temp_in: 55.2, node1_temp_out: 31.3, node2_temp_out: 31.3, node1_humidity: 43.1, node2_humidity: 44.8, node1_weight: 137.5, node2_weight: 139.4, node1_fan_rpm: 1408, node2_fan_rpm: 1378, node1_energy_kwh: 10.27, node2_energy_kwh: 10.27 },
  { time: "14:01", node1_temp_in: 56.1, node2_temp_in: 54.9, node1_temp_out: 31.35, node2_temp_out: 31.35, node1_humidity: 42.5, node2_humidity: 44.1, node1_weight: 133.6, node2_weight: 135.7, node1_fan_rpm: 1407, node2_fan_rpm: 1377, node1_energy_kwh: 10.35, node2_energy_kwh: 10.35 },
  { time: "14:06", node1_temp_in: 55.8, node2_temp_in: 54.6, node1_temp_out: 31.4, node2_temp_out: 31.4, node1_humidity: 41.9, node2_humidity: 43.5, node1_weight: 129.8, node2_weight: 132, node1_fan_rpm: 1406, node2_fan_rpm: 1376, node1_energy_kwh: 10.43, node2_energy_kwh: 10.43 },
  { time: "14:11", node1_temp_in: 55.6, node2_temp_in: 54.4, node1_temp_out: 31.45, node2_temp_out: 31.45, node1_humidity: 41.3, node2_humidity: 42.9, node1_weight: 126.1, node2_weight: 128.3, node1_fan_rpm: 1405, node2_fan_rpm: 1375, node1_energy_kwh: 10.51, node2_energy_kwh: 10.51 },
  { time: "14:16", node1_temp_in: 55.4, node2_temp_in: 54.2, node1_temp_out: 31.5, node2_temp_out: 31.5, node1_humidity: 40.9, node2_humidity: 42.4, node1_weight: 122.8, node2_weight: 125.1, node1_fan_rpm: 1405, node2_fan_rpm: 1375, node1_energy_kwh: 10.58, node2_energy_kwh: 10.58 },
  { time: "14:21", node1_temp_in: 55.2, node2_temp_in: 54.0, node1_temp_out: 31.52, node2_temp_out: 31.52, node1_humidity: 40.5, node2_humidity: 42.0, node1_weight: 119.5, node2_weight: 121.9, node1_fan_rpm: 1404, node2_fan_rpm: 1374, node1_energy_kwh: 10.64, node2_energy_kwh: 10.64 },
  { time: "14:26", node1_temp_in: 55.0, node2_temp_in: 53.8, node1_temp_out: 31.55, node2_temp_out: 31.55, node1_humidity: 40.3, node2_humidity: 41.9, node1_weight: 116.4, node2_weight: 118.9, node1_fan_rpm: 1404, node2_fan_rpm: 1374, node1_energy_kwh: 10.69, node2_energy_kwh: 10.69 },
  { time: "14:31", node1_temp_in: 54.8, node2_temp_in: 53.6, node1_temp_out: 31.58, node2_temp_out: 31.58, node1_humidity: 40.1, node2_humidity: 41.9, node1_weight: 113.8, node2_weight: 116.4, node1_fan_rpm: 1403, node2_fan_rpm: 1373, node1_energy_kwh: 10.73, node2_energy_kwh: 10.73 },
  { time: "14:36", node1_temp_in: 54.7, node2_temp_in: 53.5, node1_temp_out: 31.6, node2_temp_out: 31.6, node1_humidity: 39.9, node2_humidity: 41.8, node1_weight: 112.1, node2_weight: 114.8, node1_fan_rpm: 1403, node2_fan_rpm: 1373, node1_energy_kwh: 10.76, node2_energy_kwh: 10.76 },
  { time: "14:41", node1_temp_in: 54.6, node2_temp_in: 53.4, node1_temp_out: 31.6, node2_temp_out: 31.6, node1_humidity: 39.8, node2_humidity: 41.8, node1_weight: 110.4, node2_weight: 113.4, node1_fan_rpm: 1403, node2_fan_rpm: 1373, node1_energy_kwh: 10.792, node2_energy_kwh: 10.792 },
];
