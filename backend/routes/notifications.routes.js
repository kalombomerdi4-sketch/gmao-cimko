// =====================================================================
// Notifications internes
// =====================================================================
import express from "express";
import { db, shape, nowIso } from "../db.js";
import { authenticate } from "../auth.js";

const router = express.Router();
router.use(authenticate);

router.get("/", (req, res) => {
  const limit = Math.min(100, Math.max(5, Number(req.query.limit) || 30));
  const rows = db
    .prepare(
      `SELECT * FROM notifications WHERE (userId=? OR userId IS NULL) ORDER BY created_at DESC LIMIT ?`
    )
    .all(req.user.id, limit);
  const unread = db
    .prepare("SELECT COUNT(*) AS n FROM notifications WHERE (userId=? OR userId IS NULL) AND readAt IS NULL")
    .get(req.user.id).n;
  res.json({ unread, items: rows.map(shape.notification) });
});

router.post("/read-all", (req, res) => {
  db.prepare("UPDATE notifications SET readAt=? WHERE (userId=? OR userId IS NULL) AND readAt IS NULL")
    .run(nowIso(), req.user.id);
  res.json({ ok: true });
});

router.post("/:id/read", (req, res) => {
  db.prepare("UPDATE notifications SET readAt=? WHERE id=? AND (userId=? OR userId IS NULL)")
    .run(nowIso(), req.params.id, req.user.id);
  res.json({ ok: true });
});

export default router;
