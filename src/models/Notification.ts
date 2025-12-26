import mongoose, { Document, Schema } from 'mongoose';

export type NotificationType = 'low_stock' | 'expiry_warning' | 'expired' | 'restock' | 'system';
export type NotificationPriority = 'low' | 'medium' | 'high' | 'critical';

export interface INotification extends Document {
    _id: mongoose.Types.ObjectId;
    type: NotificationType;
    priority: NotificationPriority;
    title: string;
    message: string;
    product?: mongoose.Types.ObjectId;
    isRead: boolean;
    expiryDays?: number;
    createdAt: Date;
    updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
    {
        type: {
            type: String,
            enum: ['low_stock', 'expiry_warning', 'expired', 'restock', 'system'],
            required: true,
        },
        priority: {
            type: String,
            enum: ['low', 'medium', 'high', 'critical'],
            default: 'medium',
        },
        title: {
            type: String,
            required: [true, 'Title is required'],
            maxlength: [200, 'Title cannot exceed 200 characters'],
        },
        message: {
            type: String,
            required: [true, 'Message is required'],
            maxlength: [500, 'Message cannot exceed 500 characters'],
        },
        product: {
            type: Schema.Types.ObjectId,
            ref: 'Product',
        },
        isRead: {
            type: Boolean,
            default: false,
        },
        expiryDays: {
            type: Number,
        },
    },
    {
        timestamps: true,
    }
);

// Index for efficient queries
notificationSchema.index({ isRead: 1 });
notificationSchema.index({ type: 1 });
notificationSchema.index({ createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
