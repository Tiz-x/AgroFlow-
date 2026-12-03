"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const index_1 = __importDefault(require("../db/index"));
const auth_1 = require("../middleware/auth");
const notificationService_1 = require("../services/notificationService");
const router = (0, express_1.Router)();
// Save subscription
router.post('/subscribe', auth_1.protect, async (req, res) => {
    try {
        const { endpoint, keys } = req.body;
        if (!endpoint || !keys?.p256dh || !keys?.auth) {
            res.status(400).json({ error: 'Invalid subscription data' });
            return;
        }
        await index_1.default.pushSubscription.upsert({
            where: { endpoint },
            update: { p256dh: keys.p256dh, auth: keys.auth, userId: req.user.id },
            create: { endpoint, p256dh: keys.p256dh, auth: keys.auth, userId: req.user.id },
        });
        res.json({ success: true });
    }
    catch (err) {
        console.error('Subscribe error:', err);
        res.status(500).json({ error: 'Failed to save subscription' });
    }
});
// Remove subscription
router.post('/unsubscribe', auth_1.protect, async (req, res) => {
    try {
        const { endpoint } = req.body;
        // Prisma drops `undefined` filter fields, so `where: { endpoint: undefined }`
        // collapses to `where: {}` — which deleted every push subscription on the
        // platform for anyone who posted an empty body. Require the endpoint, and
        // scope the delete to the caller so one user cannot unsubscribe another.
        if (typeof endpoint !== 'string' || endpoint.trim() === '') {
            res.status(400).json({ error: 'A subscription endpoint is required' });
            return;
        }
        await index_1.default.pushSubscription.deleteMany({
            where: { endpoint, userId: req.user.id },
        });
        res.json({ success: true });
    }
    catch (err) {
        console.error('Unsubscribe error:', err);
        res.status(500).json({ error: 'Failed to remove subscription' });
    }
});
// Test notification
router.post('/test', auth_1.protect, async (req, res) => {
    try {
        await (0, notificationService_1.sendNotificationToUser)(req.user.id, {
            title: '🌾 AgroFlow+ Notifications Active!',
            body: 'You will now receive updates on orders, matches and new listings.',
            url: '/',
        });
        res.json({ success: true });
    }
    catch (err) {
        console.error('Test notification error:', err);
        res.status(500).json({ error: 'Failed to send test notification' });
    }
});
exports.default = router;
