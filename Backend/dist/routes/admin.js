"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const index_1 = __importDefault(require("../db/index"));
const auth_1 = require("../middleware/auth");
const adminOnly_1 = require("../middleware/adminOnly");
const router = (0, express_1.Router)();
// ── GET DASHBOARD STATS ────────────────────────────
router.get('/stats', auth_1.protect, adminOnly_1.adminOnly, async (_req, res) => {
    try {
        const [totalUsers, totalFarmers, totalBuyers, totalSellers, totalListings, totalOrders, activeListings, completedOrders, pendingOrders] = await Promise.all([
            index_1.default.user.count(),
            index_1.default.farmer.count(),
            index_1.default.buyer.count(),
            index_1.default.seller.count(),
            index_1.default.listing.count(),
            index_1.default.order.count(),
            index_1.default.listing.count({ where: { status: 'available' } }),
            index_1.default.order.count({ where: { status: 'completed' } }),
            index_1.default.order.count({ where: { status: 'placed' } }),
        ]);
        res.json({
            totalUsers,
            totalFarmers,
            totalBuyers,
            totalSellers,
            totalListings,
            totalOrders,
            activeListings,
            completedOrders,
            pendingOrders,
        });
    }
    catch (error) {
        console.error('Stats error:', error);
        res.status(500).json({ error: 'Failed to fetch stats' });
    }
});
// ── GET ALL LISTINGS (admin) ───────────────────────
router.get('/listings', auth_1.protect, adminOnly_1.adminOnly, async (_req, res) => {
    try {
        const listings = await index_1.default.listing.findMany({
            include: {
                seller: { include: { user: { select: { name: true, email: true } } } },
            },
            orderBy: { createdAt: 'desc' },
        });
        res.json({ listings });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch listings' });
    }
});
// ── DELETE LISTING (admin) ─────────────────────────
router.delete('/listings/:id', auth_1.protect, adminOnly_1.adminOnly, async (req, res) => {
    try {
        // ✅ FIX: Added String() wrapper to ensure id is a string
        await index_1.default.listing.delete({ where: { id: String(req.params.id) } });
        res.json({ message: 'Listing deleted' });
    }
    catch (error) {
        console.error('Delete listing error:', error);
        res.status(500).json({ error: 'Failed to delete listing' });
    }
});
// ── GET ALL ORDERS (admin) ─────────────────────────
router.get('/orders', auth_1.protect, adminOnly_1.adminOnly, async (_req, res) => {
    try {
        const orders = await index_1.default.order.findMany({
            include: {
                match: true,
                buyer: { include: { user: { select: { name: true } } } },
                seller: { include: { user: { select: { name: true } } } },
            },
            orderBy: { createdAt: 'desc' },
        });
        res.json({ orders });
    }
    catch (error) {
        console.error('Get orders error:', error);
        res.status(500).json({ error: 'Failed to fetch orders' });
    }
});
exports.default = router;
