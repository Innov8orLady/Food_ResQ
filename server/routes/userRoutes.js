import express from "express";
import {
  getAllUsers,
  updateUserProfile,
  toggleUserVerification,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  changePassword,
  purgeDemoData,
  adminResetUserPassword
} from "../controllers/userController.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();

router.get("/", protect, authorize("admin"), getAllUsers);
router.post("/purge-fake-records", protect, authorize("admin"), purgeDemoData);
router.put("/profile", protect, updateUserProfile);
router.put("/change-password", protect, changePassword);
router.put("/:id/verify", protect, authorize("admin"), toggleUserVerification);
router.put("/:id/reset-password", protect, authorize("admin"), adminResetUserPassword);
router.get("/notifications", protect, getNotifications);
router.put("/notifications/read-all", protect, markAllNotificationsRead);
router.put("/notifications/:id/read", protect, markNotificationRead);

export default router;

