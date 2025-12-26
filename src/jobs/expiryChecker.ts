import cron from 'node-cron';
import { Product, Notification } from '../models';

export const startExpiryChecker = (): void => {
    // Run every day at 8 AM
    cron.schedule('0 8 * * *', async () => {
        console.log('🔄 Running expiry check...');

        try {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const in7Days = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
            const in30Days = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

            // Find expired products
            const expiredProducts = await Product.find({
                isActive: true,
                expiryDate: { $exists: true, $lt: today },
                stockQuantity: { $gt: 0 },
            });

            // Find products expiring in 7 days
            const expiringIn7Days = await Product.find({
                isActive: true,
                expiryDate: { $gte: today, $lte: in7Days },
                stockQuantity: { $gt: 0 },
            });

            // Find products expiring in 30 days
            const expiringIn30Days = await Product.find({
                isActive: true,
                expiryDate: { $gt: in7Days, $lte: in30Days },
                stockQuantity: { $gt: 0 },
            });

            // Create notifications for expired
            for (const product of expiredProducts) {
                const exists = await Notification.findOne({
                    product: product._id,
                    type: 'expired',
                    createdAt: { $gte: today },
                });

                if (!exists) {
                    await Notification.create({
                        type: 'expired',
                        priority: 'critical',
                        title: 'Product Expired!',
                        message: `${product.name} (${product.sku}) has expired. ${product.stockQuantity} units in stock.`,
                        product: product._id,
                        expiryDays: 0,
                    });
                }
            }

            // Create notifications for 7 days
            for (const product of expiringIn7Days) {
                const days = Math.ceil(
                    (new Date(product.expiryDate!).getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
                );

                const exists = await Notification.findOne({
                    product: product._id,
                    type: 'expiry_warning',
                    expiryDays: { $lte: 7 },
                    createdAt: { $gte: today },
                });

                if (!exists) {
                    await Notification.create({
                        type: 'expiry_warning',
                        priority: 'high',
                        title: 'Expiring Soon!',
                        message: `${product.name} (${product.sku}) expires in ${days} days. ${product.stockQuantity} units in stock.`,
                        product: product._id,
                        expiryDays: days,
                    });
                }
            }

            // Create notifications for 30 days
            for (const product of expiringIn30Days) {
                const days = Math.ceil(
                    (new Date(product.expiryDate!).getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
                );

                const exists = await Notification.findOne({
                    product: product._id,
                    type: 'expiry_warning',
                    expiryDays: { $gt: 7, $lte: 30 },
                    createdAt: { $gte: new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000) },
                });

                if (!exists) {
                    await Notification.create({
                        type: 'expiry_warning',
                        priority: 'medium',
                        title: 'Expiry Alert',
                        message: `${product.name} (${product.sku}) expires in ${days} days. Consider applying discounts.`,
                        product: product._id,
                        expiryDays: days,
                    });
                }
            }

            console.log(`✅ Expiry check complete. Expired: ${expiredProducts.length}, 7-day: ${expiringIn7Days.length}, 30-day: ${expiringIn30Days.length}`);
        } catch (error) {
            console.error('❌ Expiry check error:', error);
        }
    });

    console.log('📅 Expiry checker scheduled (daily at 8 AM)');
};
