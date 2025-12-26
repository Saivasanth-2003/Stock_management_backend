import mongoose, { Document, Schema } from 'mongoose';

export type ExpiryStatus = 'safe' | 'expiring_60' | 'expiring_30' | 'expiring_7' | 'expired';
export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface IProduct extends Document {
    _id: mongoose.Types.ObjectId;
    name: string;
    sku: string;
    category: mongoose.Types.ObjectId;
    stockQuantity: number;
    purchasePrice: number;
    sellingPrice: number;
    expiryDate?: Date;
    supplier?: string;
    minStockLevel: number;
    imageUrl?: string;
    description?: string;
    isActive: boolean;
    totalSold: number;
    lastRestocked?: Date;
    createdAt: Date;
    updatedAt: Date;

    // Virtual fields
    expiryStatus: ExpiryStatus;
    stockStatus: StockStatus;
    profitMargin: number;
    daysUntilExpiry: number | null;
}

const productSchema = new Schema<IProduct>(
    {
        name: {
            type: String,
            required: [true, 'Product name is required'],
            trim: true,
            maxlength: [200, 'Product name cannot exceed 200 characters'],
        },
        sku: {
            type: String,
            required: [true, 'SKU is required'],
            unique: true,
            uppercase: true,
            trim: true,
        },
        category: {
            type: Schema.Types.ObjectId,
            ref: 'Category',
            required: [true, 'Category is required'],
        },
        stockQuantity: {
            type: Number,
            required: true,
            min: [0, 'Stock quantity cannot be negative'],
            default: 0,
        },
        purchasePrice: {
            type: Number,
            required: [true, 'Purchase price is required'],
            min: [0, 'Purchase price cannot be negative'],
        },
        sellingPrice: {
            type: Number,
            required: [true, 'Selling price is required'],
            min: [0, 'Selling price cannot be negative'],
        },
        expiryDate: {
            type: Date,
        },
        supplier: {
            type: String,
            trim: true,
            maxlength: [200, 'Supplier name cannot exceed 200 characters'],
        },
        minStockLevel: {
            type: Number,
            default: 10,
            min: [0, 'Minimum stock level cannot be negative'],
        },
        imageUrl: {
            type: String,
        },
        description: {
            type: String,
            maxlength: [1000, 'Description cannot exceed 1000 characters'],
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        totalSold: {
            type: Number,
            default: 0,
        },
        lastRestocked: {
            type: Date,
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Virtual: Days until expiry
productSchema.virtual('daysUntilExpiry').get(function () {
    if (!this.expiryDate) return null;
    const today = new Date();
    const expiry = new Date(this.expiryDate);
    const diffTime = expiry.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Virtual: Expiry status
productSchema.virtual('expiryStatus').get(function (): ExpiryStatus {
    if (!this.expiryDate) return 'safe';

    const days = this.daysUntilExpiry;
    if (days === null) return 'safe';

    if (days <= 0) return 'expired';
    if (days <= 7) return 'expiring_7';
    if (days <= 30) return 'expiring_30';
    if (days <= 60) return 'expiring_60';
    return 'safe';
});

// Virtual: Stock status
productSchema.virtual('stockStatus').get(function (): StockStatus {
    if (this.stockQuantity === 0) return 'out_of_stock';
    if (this.stockQuantity <= this.minStockLevel) return 'low_stock';
    return 'in_stock';
});

// Virtual: Profit margin percentage
productSchema.virtual('profitMargin').get(function () {
    if (this.purchasePrice === 0) return 0;
    return ((this.sellingPrice - this.purchasePrice) / this.purchasePrice) * 100;
});

// Index for efficient queries
productSchema.index({ category: 1 });
productSchema.index({ expiryDate: 1 });
productSchema.index({ stockQuantity: 1 });
// Note: sku index is already created by unique: true constraint

export const Product = mongoose.model<IProduct>('Product', productSchema);
