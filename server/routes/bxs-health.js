import { createRequire } from "module";
const require = createRequire(import.meta.url);
import express from "express";
const router = express.Router();

router.get("/health/live", (req, res) => {
  res.status(200).json({
    ok: true,
    service: "bxs-network",
    rpcConfigured: Boolean(process.env.BXS_RPC_URL || process.env.RPC_URL),
    timestamp: new Date().toISOString()
  });
});



export default router;
