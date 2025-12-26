import { Request, Response } from 'express';
import { Notification } from '../models';

// Get all notifications
export const getAllNotifications = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { unreadOnly, type, limit = '50' } = req.query;

        const filter: Record<string, unknown> = {};
        if (unreadOnly === 'true') filter.isRead = false;
        if (type) filter.type = type;

        const notifications = await Notification.find(filter)
            .populate('product', 'name sku')
            .sort({ createdAt: -1 })
            .limit(parseInt(String(limit), 10));

        const unreadCount = await Notification.countDocuments({ isRead: false });

        res.json({
            success: true,
            data: notifications,
            unreadCount,
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to fetch notifications' });
    }
};

// Mark notification as read
export const markAsRead = async (req: Request, res: Response): Promise<void> => {
    try {
        const notification = await Notification.findByIdAndUpdate(
            req.params.id,
            { isRead: true },
            { new: true }
        );

        if (!notification) {
            res.status(404).json({ success: false, message: 'Notification not found' });
            return;
        }

        res.json({ success: true, message: 'Notification marked as read', data: notification });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to update notification' });
    }
};

// Mark all as read
export const markAllAsRead = async (_req: Request, res: Response): Promise<void> => {
    try {
        await Notification.updateMany({ isRead: false }, { isRead: true });
        res.json({ success: true, message: 'All notifications marked as read' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to update notifications' });
    }
};

// Delete notification
export const deleteNotification = async (req: Request, res: Response): Promise<void> => {
    try {
        const notification = await Notification.findByIdAndDelete(req.params.id);
        if (!notification) {
            res.status(404).json({ success: false, message: 'Notification not found' });
            return;
        }
        res.json({ success: true, message: 'Notification deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to delete notification' });
    }
};

// Clear read notifications
export const clearReadNotifications = async (_req: Request, res: Response): Promise<void> => {
    try {
        const result = await Notification.deleteMany({ isRead: true });
        res.json({ success: true, message: `Deleted ${result.deletedCount} read notifications` });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to clear notifications' });
    }
};
