"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendNotificationToUser = sendNotificationToUser;
exports.sendNotificationToUsers = sendNotificationToUsers;
exports.getAllAdminUserIds = getAllAdminUserIds;
exports.notifyNewListing = notifyNewListing;
exports.notifyNewListingToAdmins = notifyNewListingToAdmins;
exports.notifyNewOrderToAdmins = notifyNewOrderToAdmins;
exports.notifyOrderStatusUpdate = notifyOrderStatusUpdate;
exports.notifyNewVerificationToAdmins = notifyNewVerificationToAdmins;
exports.notifyVerificationApproved = notifyVerificationApproved;
exports.notifyVerificationRejected = notifyVerificationRejected;
exports.notifyNewUserToAdmins = notifyNewUserToAdmins;
exports.notifyNewRequest = notifyNewRequest;
exports.notifyNewMatch = notifyNewMatch;
exports.notifyLowStock = notifyLowStock;
exports.notifyLowStockToAdmin = notifyLowStockToAdmin;
exports.notifyDeliveryConfirmedToSeller = notifyDeliveryConfirmedToSeller;
exports.notifyOrderCancelledToSeller = notifyOrderCancelledToSeller;
exports.notifyDemandMatched = notifyDemandMatched;
exports.notifyReviewReceived = notifyReviewReceived;
const web_push_1 = __importDefault(require("web-push"));
const index_1 = __importDefault(require("../db/index"));
// Push is a nice-to-have, not a hard dependency. This used to run with `!`
// assertions at module load, so a missing VAPID var took the whole API down
// at boot instead of just disabling notifications.
const VAPID_EMAIL = process.env.VAPID_EMAIL;
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
let pushEnabled = false;
if (VAPID_EMAIL && VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
    try {
        web_push_1.default.setVapidDetails(VAPID_EMAIL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
        pushEnabled = true;
    }
    catch (err) {
        console.error('Push notifications disabled — invalid VAPID config:', err);
    }
}
else {
    console.warn('Push notifications disabled — VAPID env vars are not configured');
}
// ── Send to one user ──────────────────────────────────────────────────
async function sendNotificationToUser(userId, payload) {
    if (!pushEnabled)
        return;
    try {
        const subs = await index_1.default.pushSubscription.findMany({ where: { userId } });
        if (!subs.length) {
            console.log(`📬 No push subscriptions found for user ${userId}`);
            return;
        }
        const message = JSON.stringify({
            title: payload.title,
            body: payload.body,
            icon: payload.icon || '/icons/icon-192x192.png',
            badge: payload.badge || '/icons/badge-72x72.png',
            url: payload.url || '/',
            tag: payload.tag || 'agroflow',
            data: payload.data || {},
            id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        });
        await Promise.allSettled(subs.map(async (sub) => {
            try {
                await web_push_1.default.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, message);
                console.log(`✅ Push sent to user ${userId}`);
            }
            catch (err) {
                if (err.statusCode === 404 || err.statusCode === 410) {
                    await index_1.default.pushSubscription.delete({ where: { id: sub.id } });
                    console.log(`🗑️ Removed expired subscription for user ${userId}`);
                }
                else {
                    console.error(`❌ Push failed for user ${userId}:`, err.message);
                }
            }
        }));
    }
    catch (err) {
        console.error('Push notification error:', err);
    }
}
// ── Send to multiple users ────────────────────────────────────────────
async function sendNotificationToUsers(userIds, payload) {
    if (!userIds.length)
        return;
    console.log(`📬 Sending push to ${userIds.length} users: ${payload.title}`);
    await Promise.allSettled(userIds.map(id => sendNotificationToUser(id, payload)));
}
// ── Get all admin user IDs ──────
async function getAllAdminUserIds() {
    const admins = await index_1.default.user.findMany({
        where: { role: 'admin' },
        select: { id: true },
    });
    console.log(`📋 Found ${admins.length} admin users`);
    return admins.map(a => a.id);
}
// ── NOTIFICATION TEMPLATES ─────────────────────────────────────────────
// ── 1. NEW LISTING ────────────────────────
async function notifyNewListing(buyerUserIds, cropType, location) {
    await sendNotificationToUsers(buyerUserIds, {
        title: `🌾 New ${cropType} Available`,
        body: `Fresh ${cropType} just listed in ${location}. Tap to view.`,
        url: '/buyer/dashboard',
        tag: 'new-listing',
        data: { type: 'new_listing', cropType, location }
    });
}
// ── 1b. NEW LISTING TO ADMIN ─────────────────────────────────────────
async function notifyNewListingToAdmins(cropType, location, sellerName, listingId) {
    const adminIds = await getAllAdminUserIds();
    await sendNotificationToUsers(adminIds, {
        title: `🌾 New ${cropType} Listing`,
        body: `${sellerName} listed ${cropType} in ${location}. Tap to review.`,
        url: '/admin/listings',
        tag: 'admin-new-listing',
        data: { type: 'new_listing_admin', cropType, location, sellerName, listingId }
    });
}
// ── 2. NEW ORDER ──────────────────────────────────────────────────────
async function notifyNewOrderToAdmins(cropType, quantity, buyerName, sellerName, orderId) {
    const adminIds = await getAllAdminUserIds();
    await sendNotificationToUsers(adminIds, {
        title: `🛒 New Order`,
        body: `${buyerName} ordered ${quantity}kg of ${cropType} from ${sellerName}.`,
        url: '/admin/orders',
        tag: 'admin-new-order',
        data: { type: 'new_order_admin', cropType, quantity, buyerName, sellerName, orderId }
    });
}
// ── 3. ORDER STATUS UPDATE ────────────────────────────────────────────
async function notifyOrderStatusUpdate(userIds, cropType, status, orderId, rider) {
    const statusMessages = {
        placed: 'Order placed successfully.',
        accepted: 'Order accepted by seller.',
        preparing: 'Seller is preparing your produce.',
        transport_assigned: 'Transport has been assigned.',
        in_transit: 'Your produce is on the way.',
        delivered: 'Produce delivered. Please confirm receipt.',
        completed: 'Order completed successfully.',
        cancelled: 'Order has been cancelled.',
    };
    const statusIcons = {
        placed: '📋',
        accepted: '✅',
        preparing: '👨‍🌾',
        transport_assigned: '🚚',
        in_transit: '🚚',
        delivered: '📦',
        completed: '⭐',
        cancelled: '❌',
    };
    // The whole point of assigning a rider is handing their contact to the
    // buyer, so put it in the notification rather than a generic message.
    let body = statusMessages[status] || `Order status: ${status}`;
    if (status === 'transport_assigned' && rider?.riderName) {
        body = rider.riderPhone
            ? `${rider.riderName} is delivering your order — ${rider.riderPhone}`
            : `${rider.riderName} is delivering your order.`;
    }
    await sendNotificationToUsers(userIds, {
        title: `${statusIcons[status] || '📦'} Order Update — ${cropType}`,
        body,
        url: '/orders',
        tag: 'order-update',
        data: { type: 'order_update', status, cropType, orderId, ...(rider || {}) }
    });
}
// ── 4. SELLER VERIFICATION REQUEST ──────────────────────────────────
async function notifyNewVerificationToAdmins(sellerName, sellerEmail, sellerId) {
    const adminIds = await getAllAdminUserIds();
    await sendNotificationToUsers(adminIds, {
        title: `🆕 Verification Request`,
        body: `${sellerName} (${sellerEmail}) submitted verification. Tap to review.`,
        url: '/admin/verification',
        tag: 'new-verification',
        data: { type: 'new_verification', sellerName, sellerEmail, sellerId }
    });
}
// ── 5. VERIFICATION APPROVED ──────────────────────────────────────────
async function notifyVerificationApproved(sellerUserId, sellerName) {
    await sendNotificationToUser(sellerUserId, {
        title: `✅ Verification Approved`,
        body: `Congratulations ${sellerName}! You can now start selling.`,
        url: '/seller/dashboard',
        tag: 'verification-approved',
        data: { type: 'verification_approved' }
    });
}
// ── 6. VERIFICATION REJECTED ──────────────────────────────────────────
async function notifyVerificationRejected(sellerUserId, sellerName, reason) {
    await sendNotificationToUser(sellerUserId, {
        title: `❌ Verification Rejected`,
        body: `Hi ${sellerName}, your verification was rejected. Reason: ${reason}`,
        url: '/seller/dashboard',
        tag: 'verification-rejected',
        data: { type: 'verification_rejected', reason }
    });
}
// ── 7. NEW USER REGISTRATION ──────────────────────────────────────────
async function notifyNewUserToAdmins(userName, userEmail, role) {
    const adminIds = await getAllAdminUserIds();
    await sendNotificationToUsers(adminIds, {
        title: `👤 New ${role} Registered`,
        body: `${userName} (${userEmail}) just joined as a ${role}.`,
        url: '/admin/users',
        tag: 'new-user',
        data: { type: 'new_user', userName, userEmail, role }
    });
}
// ── 8. NEW REQUEST FROM BUYER ──────────────────────────────────────────
async function notifyNewRequest(sellerUserId, cropType, quantity) {
    await sendNotificationToUser(sellerUserId, {
        title: '🛒 New Buy Request',
        body: `Someone wants to buy ${quantity}kg of your ${cropType}.`,
        url: '/seller/requests',
        tag: 'new-request',
        data: { type: 'new_request', cropType, quantity }
    });
}
// ── 9. NEW MATCH FOUND ────────────────────────────────────────────────
async function notifyNewMatch(userIds, cropType) {
    await sendNotificationToUsers(userIds, {
        title: '🤝 New Match Found',
        body: `A match has been found for ${cropType}. Tap to view.`,
        url: '/matches',
        tag: 'new-match',
        data: { type: 'new_match', cropType }
    });
}
// ── 10. LOW STOCK ALERT ──────────────────────────────────────────────
async function notifyLowStock(sellerUserId, cropType, remainingQty) {
    await sendNotificationToUser(sellerUserId, {
        title: '⚠️ Low Stock Alert',
        body: `Your ${cropType} is almost sold out! Only ${remainingQty}kg left.`,
        url: '/seller/dashboard',
        tag: 'low-stock',
        data: { type: 'low_stock', cropType, remainingQty }
    });
}
// ── 10b. LOW STOCK TO ADMIN ──────────────────────────────────────────
async function notifyLowStockToAdmin(cropType, remainingQty, sellerName) {
    const adminIds = await getAllAdminUserIds();
    await sendNotificationToUsers(adminIds, {
        title: `⚠️ Low Stock Alert`,
        body: `${sellerName}'s ${cropType} is running low. Only ${remainingQty}kg left.`,
        url: '/admin/listings',
        tag: 'admin-low-stock',
        data: { type: 'low_stock_admin', cropType, remainingQty, sellerName }
    });
}
// ── 11. DELIVERY CONFIRMED ────────────────────────────────────────────
async function notifyDeliveryConfirmedToSeller(sellerUserId, cropType) {
    await sendNotificationToUser(sellerUserId, {
        title: '✅ Delivery Confirmed',
        body: `The buyer has confirmed delivery of ${cropType}.`,
        url: '/seller/orders',
        tag: 'delivery-confirmed',
        data: { type: 'delivery_confirmed', cropType }
    });
}
// ── 12. ORDER CANCELLED ──────────────────────────────────────────────
async function notifyOrderCancelledToSeller(sellerUserId, cropType, quantity) {
    await sendNotificationToUser(sellerUserId, {
        title: '❌ Order Cancelled',
        body: `A buyer cancelled their order for ${quantity}kg of ${cropType}.`,
        url: '/seller/orders',
        tag: 'order-cancelled',
        data: { type: 'order_cancelled', cropType, quantity }
    });
}
// ── 13. DEMAND MATCHED ──────────────────────────────────────────────
async function notifyDemandMatched(buyerUserId, cropType, sellerName) {
    await sendNotificationToUser(buyerUserId, {
        title: '🎯 Demand Matched',
        body: `${sellerName} has produce matching your demand for ${cropType}.`,
        url: '/buyer/dashboard',
        tag: 'demand-matched',
        data: { type: 'demand_matched', cropType, sellerName }
    });
}
// ── 14. REVIEW RECEIVED ──────────────────────────────────────────────
async function notifyReviewReceived(sellerUserId, cropType, rating) {
    await sendNotificationToUser(sellerUserId, {
        title: `⭐ New Review`,
        body: `You received a ${rating}-star review for ${cropType}.`,
        url: '/seller/reviews',
        tag: 'new-review',
        data: { type: 'new_review', cropType, rating }
    });
}
