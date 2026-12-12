import "dotenv/config";
import cors from "cors";
import express from "express";
import { db } from "./config/db";
import { initializeDatabase } from "./config/initializeDatabase";
import routes from "./routes";
import authRoutes from "./routes/authRoutes";
import controlRoutes from "./routes/controlRoutes";
import alertRoutes from "./routes/alertRoutes";
import iotRoutes from "./routes/iotRoutes";
import { startDemoSimulator } from "./services/demoSimulator";

const app = express();
const port = Number(process.env.PORT ?? 5000);

app.use(cors());
app.use(express.json());

app.get("/api/health", async (_request, response) => {
  try {
    await db.query("SELECT 1");
    response.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("Health check database query failed:", error);
    response.status(503).json({ status: "error", database: "disconnected" });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api", routes);
app.use("/api/control", controlRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/iot", iotRoutes);

void initializeDatabase()
  .then(() => {
    const server = app.listen(port, () => {
      console.log(`Drying Oven IoT API listening on port ${port}`);
      if (process.env.ENABLE_DEMO_SIMULATOR === "true") {
        const stopDemoSimulator = startDemoSimulator();
        server.once("close", stopDemoSimulator);
      }
    });
  })
  .catch(async (error: unknown) => {
    console.error("Failed to initialize the drying oven database:", error);
    await db.end();
    process.exitCode = 1;
  });
