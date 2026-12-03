"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const aiController_1 = require("../controllers/aiController");
const router = (0, express_1.Router)();
// POST /api/ai/chat       — main chat endpoint (farmer must be logged in)
router.post('/chat', auth_1.protect, aiController_1.chat);
// POST /api/ai/crop-check — validate crop name
router.post('/crop-check', auth_1.protect, aiController_1.cropCheck);
exports.default = router;
