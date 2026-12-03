"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminOnly = adminOnly;
function adminOnly(req, res, next) {
    if (req.user?.role !== 'admin') {
        res.status(403).json({ error: 'Access denied — admins only' });
        return;
    }
    next();
}
