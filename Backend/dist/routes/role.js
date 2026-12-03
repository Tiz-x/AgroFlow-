"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const index_1 = __importDefault(require("../db/index"));
const router = (0, express_1.Router)();
// Switch to Farmer role
router.post('/switch-to-farmer', auth_1.protect, async (req, res) => {
    try {
        // Update user role to farmer
        const user = await index_1.default.user.update({
            where: { id: req.user.id },
            data: { role: 'farmer' }
        });
        // Ensure farmer profile exists
        let farmer = await index_1.default.farmer.findUnique({
            where: { userId: user.id }
        });
        if (!farmer) {
            farmer = await index_1.default.farmer.create({
                data: {
                    userId: user.id,
                    location: user.location || 'Akure'
                }
            });
        }
        res.json({
            success: true,
            role: 'farmer',
            user: { id: user.id, name: user.name, email: user.email, role: user.role }
        });
    }
    catch (error) {
        console.error('Switch to farmer error:', error);
        res.status(500).json({ error: 'Failed to switch role' });
    }
});
// Switch to Seller role
router.post('/switch-to-seller', auth_1.protect, async (req, res) => {
    try {
        // Update user role to seller
        const user = await index_1.default.user.update({
            where: { id: req.user.id },
            data: { role: 'seller' }
        });
        // Ensure seller profile exists
        let seller = await index_1.default.seller.findUnique({
            where: { userId: user.id }
        });
        if (!seller) {
            seller = await index_1.default.seller.create({
                data: { userId: user.id }
            });
        }
        res.json({
            success: true,
            role: 'seller',
            user: { id: user.id, name: user.name, email: user.email, role: user.role }
        });
    }
    catch (error) {
        console.error('Switch to seller error:', error);
        res.status(500).json({ error: 'Failed to switch role' });
    }
});
// Switch to Buyer role
router.post('/switch-to-buyer', auth_1.protect, async (req, res) => {
    try {
        // Update user role to buyer
        const user = await index_1.default.user.update({
            where: { id: req.user.id },
            data: { role: 'buyer' }
        });
        // Ensure buyer profile exists
        let buyer = await index_1.default.buyer.findUnique({
            where: { userId: user.id }
        });
        if (!buyer) {
            buyer = await index_1.default.buyer.create({
                data: { userId: user.id }
            });
        }
        res.json({
            success: true,
            role: 'buyer',
            user: { id: user.id, name: user.name, email: user.email, role: user.role }
        });
    }
    catch (error) {
        console.error('Switch to buyer error:', error);
        res.status(500).json({ error: 'Failed to switch role' });
    }
});
// Get current role and ensure profiles exist
router.get('/current-role', auth_1.protect, async (req, res) => {
    try {
        const user = await index_1.default.user.findUnique({
            where: { id: req.user.id },
            include: {
                farmer: true,
                seller: true,
                buyer: true
            }
        });
        // Auto-create missing profiles based on role
        if (user?.role === 'farmer' && !user.farmer) {
            await index_1.default.farmer.create({
                data: { userId: user.id, location: user.location || 'Akure' }
            });
        }
        if (user?.role === 'seller' && !user.seller) {
            await index_1.default.seller.create({
                data: { userId: user.id }
            });
        }
        if (user?.role === 'buyer' && !user.buyer) {
            await index_1.default.buyer.create({
                data: { userId: user.id }
            });
        }
        res.json({
            role: user?.role || 'farmer',
            hasFarmer: !!user?.farmer,
            hasSeller: !!user?.seller,
            hasBuyer: !!user?.buyer
        });
    }
    catch (error) {
        console.error('Get current role error:', error);
        res.status(500).json({ error: 'Failed to get current role' });
    }
});
exports.default = router;
