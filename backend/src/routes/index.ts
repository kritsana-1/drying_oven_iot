import { Router } from "express";
import dashboardRoutes from "./dashboardRoutes";
import batchRoutes from "./batchRoutes";
import nodeRoutes from "./nodeRoutes";
import historyRoutes from "./historyRoutes";
import userRoutes from "./userRoutes";

const router = Router();

router.use("/dashboard", dashboardRoutes);
router.use("/batches", batchRoutes);
router.use("/nodes", nodeRoutes);
router.use("/history", historyRoutes);
router.use("/users", userRoutes);

export default router;
