import mongoose, { Document, Schema } from 'mongoose';

export interface ISale extends Document {
    _id: mongoose.Types.ObjectId;
    product: mongoose.Types.ObjectId;
    quantity: number;
    unitPrice: number;
    totalAmount: number;
    purchasePrice: number;
    profit: number;
    saleDate: Date;
    notes?: string;
    createdAt: Date;
    updatedAt: Date;
}

const saleSchema = new Schema<ISale>(
    {
        product: {
            type: Schema.Types.ObjectId,
            ref: 'Product',
            required: [true, 'Product is required'],
        },
        quantity: {
            type: Number,
            required: [true, 'Quantity is required'],
            min: [1, 'Quantity must be at least 1'],
        },
        unitPrice: {
            type: Number,
            required: [true, 'Unit price is required'],
            min: [0, 'Unit price cannot be negative'],
        },
        totalAmount: {
            type: Number,
            required: true,
        },
        purchasePrice: {
            type: Number,
            required: true,
        },
        profit: {
            type: Number,
            required: true,
        },
        saleDate: {
            type: Date,
            default: Date.now,
        },
        notes: {
            type: String,
            maxlength: [500, 'Notes cannot exceed 500 characters'],
        },
    },
    {
        timestamps: true,
    }
);

// Index for efficient queries
saleSchema.index({ product: 1 });
saleSchema.index({ saleDate: -1 });
saleSchema.index({ createdAt: -1 });

export const Sale = mongoose.model<ISale>('Sale', saleSchema);
