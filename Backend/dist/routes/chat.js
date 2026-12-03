"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const index_1 = __importDefault(require("../db/index"));
const router = (0, express_1.Router)();
const getParam = (param) => Array.isArray(param) ? param[0] : param || '';
// ── GET /chat/sessions ────────────────────────────────────────
router.get('/sessions', auth_1.protect, async (req, res) => {
    try {
        const sessions = await index_1.default.chatSession.findMany({
            where: { userId: req.user.id },
            include: { messages: { orderBy: { createdAt: 'asc' } } },
            orderBy: { updatedAt: 'desc' },
        });
        res.json({ sessions });
    }
    catch (error) {
        console.error('Get sessions error:', error);
        res.status(500).json({ error: 'Failed to get sessions', detail: error.message });
    }
});
// ── POST /chat/sessions ───────────────────────────────────────
router.post('/sessions', auth_1.protect, async (req, res) => {
    try {
        const { title } = req.body;
        const session = await index_1.default.chatSession.create({
            data: { userId: req.user.id, title: title || 'New Chat' },
        });
        res.json({ session });
    }
    catch (error) {
        console.error('Create session error:', error);
        res.status(500).json({ error: 'Failed to create session', detail: error.message });
    }
});
// ── POST /chat/sessions/:sessionId/messages ───────────────────
router.post('/sessions/:sessionId/messages', auth_1.protect, async (req, res) => {
    try {
        const sessionId = getParam(req.params.sessionId);
        const { role, content, isVoice, voiceText, language } = req.body;
        const session = await index_1.default.chatSession.findFirst({
            where: { id: sessionId, userId: req.user.id },
        });
        if (!session) {
            res.status(404).json({ error: 'Session not found' });
            return;
        }
        const message = await index_1.default.chatMessage.create({
            data: {
                sessionId,
                role,
                content,
                isVoice: isVoice ?? false,
                voiceText: voiceText ?? null,
                language: language ?? null,
            },
        });
        await index_1.default.chatSession.update({
            where: { id: sessionId },
            data: { updatedAt: new Date() },
        });
        res.json({ message });
    }
    catch (error) {
        console.error('Save message error:', error);
        res.status(500).json({ error: 'Failed to save message', detail: error.message });
    }
});
// ── DELETE /chat/sessions/:sessionId ─────────────────────────
router.delete('/sessions/:sessionId', auth_1.protect, async (req, res) => {
    try {
        const sessionId = getParam(req.params.sessionId);
        await index_1.default.chatMessage.deleteMany({ where: { sessionId } });
        await index_1.default.chatSession.delete({
            where: { id: sessionId, userId: req.user.id },
        });
        res.json({ message: 'Session deleted' });
    }
    catch (error) {
        console.error('Delete session error:', error);
        res.status(500).json({ error: 'Failed to delete session', detail: error.message });
    }
});
exports.default = router;
