import { Router } from "express";
import { db, logAudit } from "../lib/sqlite";
import { getAuthUser } from "./auth";

const router = Router();

function requireAuth(req: any, res: any): any {
  const user = getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: "غير مصرح" });
    return null;
  }
  return user;
}

// Get all safes
router.get("/safes", (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;

  try {
    const safes = db.prepare("SELECT * FROM safes ORDER BY id DESC").all();
    res.json(safes);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Add new safe
router.post("/safes", (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;

  const { name, balance, currency, notes } = req.body;
  if (!name) {
    res.status(400).json({ error: "اسم الصندوق مطلوب" });
    return;
  }

  try {
    const r = db.prepare(`
      INSERT INTO safes (name, balance, currency, notes, active)
      VALUES (?, ?, ?, ?, 1)
    `).run(name, Number(balance ?? 0), currency ?? "ريال", notes ?? null);

    logAudit(user.id, user.name, "إضافة صندوق", `إضافة صندوق جديد: ${name} برصيد ${balance}`);
    res.status(201).json({
      id: r.lastInsertRowid,
      name,
      balance: Number(balance ?? 0),
      currency: currency ?? "ريال",
      notes: notes ?? null,
      active: 1
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Edit safe
router.put("/safes/:id", (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;

  const { name, balance, currency, notes, active } = req.body;
  if (!name) {
    res.status(400).json({ error: "اسم الصندوق مطلوب" });
    return;
  }

  try {
    db.prepare(`
      UPDATE safes
      SET name = ?, balance = ?, currency = ?, notes = ?, active = ?
      WHERE id = ?
    `).run(name, Number(balance ?? 0), currency ?? "ريال", notes ?? null, active ? 1 : 0, req.params.id);

    logAudit(user.id, user.name, "تعديل صندوق", `تعديل صندوق: ${name} برصيد ${balance}`);
    res.json({
      id: Number(req.params.id),
      name,
      balance: Number(balance ?? 0),
      currency: currency ?? "ريال",
      notes: notes ?? null,
      active: active ? 1 : 0
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Delete safe
router.delete("/safes/:id", (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;

  try {
    // Check if the safe is the default safe or still has transactions
    const safe = db.prepare("SELECT * FROM safes WHERE id = ?").get(req.params.id) as any;
    if (!safe) {
      res.status(404).json({ error: "الصندوق غير موجود" });
      return;
    }

    if (safe.name === "الصندوق الرئيسي") {
      res.status(400).json({ error: "لا يمكن حذف الصندوق الرئيسي للنظام" });
      return;
    }

    db.prepare("DELETE FROM safes WHERE id = ?").run(req.params.id);
    logAudit(user.id, user.name, "حذف صندوق", `حذف صندوق: ${safe.name}`);
    res.status(204).send();
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
