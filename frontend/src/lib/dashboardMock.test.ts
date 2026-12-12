import { describe, expect, it } from "vitest";
import { mockChartData, mockNodes } from "./dashboardMock";

describe("dashboard mock data", () => {
  it("contains twelve points spaced five minutes apart", () => {
    expect(mockChartData).toHaveLength(12);
    expect(mockChartData[0].time).toBe("13:46");
    expect(mockChartData[mockChartData.length - 1].time).toBe("14:41");

    for (let index = 1; index < mockChartData.length; index += 1) {
      const previous = mockChartData[index - 1].time.split(":").map(Number);
      const current = mockChartData[index].time.split(":").map(Number);
      const previousMinutes = previous[0] * 60 + previous[1];
      const currentMinutes = current[0] * 60 + current[1];
      expect(currentMinutes - previousMinutes).toBe(5);
    }
  });

  it("keeps the latest chart readings aligned with both node cards", () => {
    const latest = mockChartData[mockChartData.length - 1];

    expect(latest.node1_temp_in).toBe(mockNodes[0].reading.temp_in);
    expect(latest.node1_temp_out).toBe(mockNodes[0].reading.temp_out);
    expect(latest.node1_humidity).toBe(mockNodes[0].reading.humidity);
    expect(latest.node1_weight).toBe(mockNodes[0].reading.weight);
    expect(latest.node1_fan_rpm).toBe(mockNodes[0].reading.fan_rpm);
    expect(latest.node1_energy_kwh).toBe(mockNodes[0].reading.energy_kwh);
    expect(latest.node2_temp_in).toBe(mockNodes[1].reading.temp_in);
    expect(latest.node2_temp_out).toBe(mockNodes[1].reading.temp_out);
    expect(latest.node2_humidity).toBe(mockNodes[1].reading.humidity);
    expect(latest.node2_weight).toBe(mockNodes[1].reading.weight);
    expect(latest.node2_fan_rpm).toBe(mockNodes[1].reading.fan_rpm);
    expect(latest.node2_energy_kwh).toBe(mockNodes[1].reading.energy_kwh);
  });
});
