import bcrypt from "bcryptjs";
import { User } from "../models/User.js";
import { Notification } from "../models/Notification.js";
import { FoodListing } from "../models/FoodListing.js";
import { Claim } from "../models/Claim.js";

export const getAllUsers = async (req, res, next) => {
  try {
    const users = await User.find();
    const safeUsers = users.map(({ password, ...u }) => u);
    res.json({ success: true, count: safeUsers.length, users: safeUsers });
  } catch (error) {
    next(error);
  }
};

export const updateUserProfile = async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { name, phone, organizationName, organizationType, location, capacity, dietaryPreferences } = req.body;

    const updates = {};
    if (name) updates.name = name;
    if (phone) updates.phone = phone;
    if (organizationName) updates.organizationName = organizationName;
    if (organizationType) updates.organizationType = organizationType;
    if (location) updates.location = location;
    if (capacity) updates.capacity = Number(capacity);
    if (dietaryPreferences) updates.dietaryPreferences = dietaryPreferences;

    const updated = await User.findByIdAndUpdate(userId, updates, { new: true });
    const { password: _, ...safeUser } = updated;
    res.json({ success: true, message: "Profile updated successfully", user: safeUser });
  } catch (error) {
    next(error);
  }
};

export const toggleUserVerification = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const updated = await User.findByIdAndUpdate(id, { verified: !user.verified }, { new: true });
    res.json({ success: true, message: `User verification updated to ${updated.verified}`, user: updated });
  } catch (error) {
    next(error);
  }
};

export const getNotifications = async (req, res, next) => {
  try {
    const userId = String(req.user._id || req.user.id);
    const role = req.user.role;
    let notifications = await Notification.find({ userId });

    const existingRefs = new Set(notifications.map(n => n.refKey).filter(Boolean));
    const existingLinks = new Set(notifications.map(n => n.link).filter(Boolean));
    const createdAny = [];

    try {
      if (role === "recipient") {
        // Sync available food listings so recipients see current available food alerts
        const availableListings = await FoodListing.find({ status: "AVAILABLE" });
        availableListings.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        for (const item of availableListings.slice(0, 10)) {
          const itemId = String(item._id || item.id);
          const refKey = `avail_${itemId}`;
          const link = `/recipient/food/${itemId}`;
          if (!existingRefs.has(refKey) && !existingLinks.has(link)) {
            const created = await Notification.create({
              userId,
              title: (item.urgency === "URGENT" || item.urgency === "IMMEDIATE")
                ? `Urgent Food Available: ${item.foodName}`
                : `New Food Available: ${item.foodName}`,
              message: `${item.quantity} ${item.unit || "meals/packets"} from ${item.donorOrg || item.donorName || "Donor"} (${item.location?.city || "Local"}) is ready to claim.`,
              type: (item.urgency === "URGENT" || item.urgency === "IMMEDIATE") ? "expiry" : "food",
              link,
              refKey
            });
            createdAny.push(created);
            existingRefs.add(refKey);
          }
        }

        // Sync recipient's claimed food records
        const myClaims = await Claim.find({ recipientId: userId });
        for (const c of myClaims.slice(0, 10)) {
          const claimId = String(c._id || c.id);
          const refKey = `rec_claim_${claimId}`;
          if (!existingRefs.has(refKey) && !notifications.some(n => n.type === "claim" && n.message?.includes(String(c.quantity)))) {
            const listing = await FoodListing.findById(c.listingId);
            const created = await Notification.create({
              userId,
              title: `Claimed Food (${c.status}): ${listing?.foodName || "Surplus Food"}`,
              message: `You claimed ${c.quantity} ${listing?.unit || "items"} from ${listing?.donorOrg || listing?.donorName || "Donor"}.`,
              type: "claim",
              link: "/recipient/claims",
              refKey
            });
            createdAny.push(created);
            existingRefs.add(refKey);
          }
        }
      } else if (role === "donor") {
        // Sync donor's claimed food alerts
        const donorClaims = await Claim.find({ donorId: userId });
        for (const c of donorClaims.slice(0, 10)) {
          const claimId = String(c._id || c.id);
          const refKey = `donor_claim_${claimId}`;
          if (!existingRefs.has(refKey)) {
            const listing = await FoodListing.findById(c.listingId);
            const created = await Notification.create({
              userId,
              title: `Food Claimed: ${listing?.foodName || "Surplus Food"}`,
              message: `${c.recipientOrg || c.recipientName || "An NGO"} claimed ${c.quantity} ${listing?.unit || "items"} (${c.status}).`,
              type: "claim",
              link: "/donor/claims",
              refKey
            });
            createdAny.push(created);
            existingRefs.add(refKey);
          }
        }

        // Sync donor's active available listings
        const myAvailable = await FoodListing.find({ donorId: userId, status: "AVAILABLE" });
        for (const item of myAvailable.slice(0, 5)) {
          const itemId = String(item._id || item.id);
          const refKey = `donor_avail_${itemId}`;
          const link = `/donor/listings/${itemId}`;
          if (!existingRefs.has(refKey) && !existingLinks.has(link)) {
            const created = await Notification.create({
              userId,
              title: `Available Listing Live: ${item.foodName}`,
              message: `${item.quantity} ${item.unit || "meals/packets"} is currently live for nearby NGOs to claim.`,
              type: "food",
              link,
              refKey
            });
            createdAny.push(created);
            existingRefs.add(refKey);
          }
        }
      }
    } catch (syncErr) {
      console.warn("[Notifications] Sync warning:", syncErr.message);
    }

    if (createdAny.length > 0) {
      notifications = [...createdAny, ...notifications];
    }

    notifications.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({ success: true, count: notifications.length, notifications });
  } catch (error) {
    next(error);
  }
};

export const markNotificationRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    await Notification.findByIdAndUpdate(id, { isRead: true });
    res.json({ success: true, message: "Notification marked as read" });
  } catch (error) {
    next(error);
  }
};

export const markAllNotificationsRead = async (req, res, next) => {
  try {
    const userId = String(req.user._id || req.user.id);
    const notifications = await Notification.find({ userId });
    await Promise.allSettled(
      notifications
        .filter(n => !n.isRead)
        .map(n => Notification.findByIdAndUpdate(n._id || n.id, { isRead: true }))
    );
    res.json({ success: true, message: "All notifications marked as read" });
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: "Current and new passwords are required." });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: "New password must be at least 6 characters long." });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Incorrect current password." });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    await User.findByIdAndUpdate(userId, { password: hashedPassword });

    res.json({ success: true, message: "Password updated successfully." });
  } catch (error) {
    next(error);
  }
};

export const purgeDemoData = async (req, res, next) => {
  try {
    const { purgeAllFakeRecords } = await import("../services/seedService.js");
    await purgeAllFakeRecords();
    res.json({ success: true, message: "All fake records, mock listings, claims, and demo users have been completely cleared." });
  } catch (error) {
    next(error);
  }
};

export const adminResetUserPassword = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;
    if (!newPassword || newPassword.trim().length < 6) {
      return res.status(400).json({ success: false, message: "New password must be at least 6 characters long." });
    }
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword.trim(), salt);
    const updated = await User.findByIdAndUpdate(id, { password: hashedPassword }, { new: true });
    if (!updated) return res.status(404).json({ success: false, message: "User not found." });
    res.json({ success: true, message: `Password reset successfully for ${updated.email}` });
  } catch (error) {
    next(error);
  }
};


