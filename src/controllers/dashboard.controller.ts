import { Request, Response } from 'express';
import { Product, Category, Sale, Notification } from '../models';

// Get dashboard overview stats
export const getDashboardStats = async (
    _req: Request,
    res: Response
): Promise<void> => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const [
            totalProducts,
            totalCategories,
            lowStockCount,
            outOfStockCount,
            expiringSoonCount,
            expiredCount,
            todaySales,
            totalStockValue,
            unreadNotifications,
        ] = await Promise.all([
            // Total active products
            Product.countDocuments({ isActive: true }),

            // Total active categories
            Category.countDocuments({ isActive: true }),

            // Low stock products
            Product.countDocuments({
                isActive: true,
                $expr: {
                    $and: [
                        { $gt: ['$stockQuantity', 0] },
                        { $lte: ['$stockQuantity', '$minStockLevel'] },
                    ],
                },
            }),

            // Out of stock products
            Product.countDocuments({ isActive: true, stockQuantity: 0 }),

            // Expiring in 30 days
            Product.countDocuments({
                isActive: true,
                expiryDate: {
                    $exists: true,
                    $gte: today,
                    $lte: new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000),
                },
            }),

            // Already expired
            Product.countDocuments({
                isActive: true,
                expiryDate: { $exists: true, $lt: today },
            }),

            // Today's sales
            Sale.aggregate([
                { $match: { saleDate: { $gte: today } } },
                {
                    $group: {
                        _id: null,
                        count: { $sum: 1 },
                        revenue: { $sum: '$totalAmount' },
                        profit: { $sum: '$profit' },
                        quantity: { $sum: '$quantity' },
                    },
                },
            ]),

            // Total stock value
            Product.aggregate([
                { $match: { isActive: true } },
                {
                    $group: {
                        _id: null,
                        totalCostValue: {
                            $sum: { $multiply: ['$stockQuantity', '$purchasePrice'] },
                        },
                        totalRetailValue: {
                            $sum: { $multiply: ['$stockQuantity', '$sellingPrice'] },
                        },
                    },
                },
            ]),

            // Unread notifications count
            Notification.countDocuments({ isRead: false }),
        ]);

        const salesData = todaySales[0] || {
            count: 0,
            revenue: 0,
            profit: 0,
            quantity: 0,
        };

        const stockData = totalStockValue[0] || {
            totalCostValue: 0,
            totalRetailValue: 0,
        };

        res.json({
            success: true,
            data: {
                products: {
                    total: totalProducts,
                    lowStock: lowStockCount,
                    outOfStock: outOfStockCount,
                },
                categories: totalCategories,
                expiry: {
                    expiringSoon: expiringSoonCount,
                    expired: expiredCount,
                },
                todaySales: salesData,
                stockValue: stockData,
                unreadNotifications,
            },
        });
    } catch (error) {
        console.error('Get dashboard stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch dashboard stats',
        });
    }
};

// Get expiry timeline chart data
export const getExpiryTimeline = async (
    _req: Request,
    res: Response
): Promise<void> => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const in7Days = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
        const in30Days = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
        const in60Days = new Date(today.getTime() + 60 * 24 * 60 * 60 * 1000);

        const [expired, within7, within30, within60, safe] = await Promise.all([
            Product.countDocuments({
                isActive: true,
                expiryDate: { $exists: true, $lt: today },
            }),
            Product.countDocuments({
                isActive: true,
                expiryDate: { $gte: today, $lte: in7Days },
            }),
            Product.countDocuments({
                isActive: true,
                expiryDate: { $gt: in7Days, $lte: in30Days },
            }),
            Product.countDocuments({
                isActive: true,
                expiryDate: { $gt: in30Days, $lte: in60Days },
            }),
            Product.countDocuments({
                isActive: true,
                $or: [
                    { expiryDate: { $exists: false } },
                    { expiryDate: { $gt: in60Days } },
                ],
            }),
        ]);

        res.json({
            success: true,
            data: [
                { label: 'Expired', value: expired, color: '#ef4444' },
                { label: 'Within 7 Days', value: within7, color: '#f97316' },
                { label: 'Within 30 Days', value: within30, color: '#eab308' },
                { label: 'Within 60 Days', value: within60, color: '#3b82f6' },
                { label: 'Safe', value: safe, color: '#22c55e' },
            ],
        });
    } catch (error) {
        console.error('Get expiry timeline error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch expiry timeline',
        });
    }
};

// Get category distribution
export const getCategoryDistribution = async (
    _req: Request,
    res: Response
): Promise<void> => {
    try {
        const distribution = await Product.aggregate([
            { $match: { isActive: true } },
            {
                $group: {
                    _id: '$category',
                    count: { $sum: 1 },
                    totalStock: { $sum: '$stockQuantity' },
                    totalValue: { $sum: { $multiply: ['$stockQuantity', '$sellingPrice'] } },
                },
            },
            {
                $lookup: {
                    from: 'categories',
                    localField: '_id',
                    foreignField: '_id',
                    as: 'category',
                },
            },
            { $unwind: '$category' },
            {
                $project: {
                    _id: 0,
                    categoryId: '$_id',
                    name: '$category.name',
                    productCount: '$count',
                    totalStock: 1,
                    totalValue: 1,
                },
            },
            { $sort: { totalValue: -1 } },
        ]);

        res.json({
            success: true,
            data: distribution,
        });
    } catch (error) {
        console.error('Get category distribution error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch category distribution',
        });
    }
};

// Get stock overview
export const getStockOverview = async (
    _req: Request,
    res: Response
): Promise<void> => {
    try {
        const overview = await Product.aggregate([
            { $match: { isActive: true } },
            {
                $project: {
                    stockStatus: {
                        $cond: {
                            if: { $eq: ['$stockQuantity', 0] },
                            then: 'out_of_stock',
                            else: {
                                $cond: {
                                    if: { $lte: ['$stockQuantity', '$minStockLevel'] },
                                    then: 'low_stock',
                                    else: 'in_stock',
                                },
                            },
                        },
                    },
                },
            },
            {
                $group: {
                    _id: '$stockStatus',
                    count: { $sum: 1 },
                },
            },
        ]);

        const result = {
            inStock: 0,
            lowStock: 0,
            outOfStock: 0,
        };

        overview.forEach((item) => {
            if (item._id === 'in_stock') result.inStock = item.count;
            if (item._id === 'low_stock') result.lowStock = item.count;
            if (item._id === 'out_of_stock') result.outOfStock = item.count;
        });

        res.json({
            success: true,
            data: result,
        });
    } catch (error) {
        console.error('Get stock overview error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch stock overview',
        });
    }
};

// Get recent activity
export const getRecentActivity = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { limit = '10' } = req.query;

        const [recentSales, recentNotifications] = await Promise.all([
            Sale.find()
                .populate('product', 'name sku')
                .sort({ createdAt: -1 })
                .limit(parseInt(String(limit), 10) / 2),
            Notification.find()
                .sort({ createdAt: -1 })
                .limit(parseInt(String(limit), 10) / 2),
        ]);

        // Combine and sort by date
        const activities = [
            ...recentSales.map((sale) => ({
                type: 'sale',
                id: sale._id,
                message: `Sold ${sale.quantity} units of ${(sale.product as any)?.name || 'Unknown'}`,
                amount: sale.totalAmount,
                timestamp: sale.createdAt,
            })),
            ...recentNotifications.map((notif) => ({
                type: notif.type,
                id: notif._id,
                message: notif.message,
                priority: notif.priority,
                timestamp: notif.createdAt,
            })),
        ].sort(
            (a, b) =>
                new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );

        res.json({
            success: true,
            data: activities.slice(0, parseInt(String(limit), 10)),
        });
    } catch (error) {
        console.error('Get recent activity error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch recent activity',
        });
    }
};

// Get profit/loss overview
export const getProfitLossOverview = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { period = 'month' } = req.query;

        let startDate = new Date();
        switch (period) {
            case 'week':
                startDate.setDate(startDate.getDate() - 7);
                break;
            case 'month':
                startDate.setMonth(startDate.getMonth() - 1);
                break;
            case 'year':
                startDate.setFullYear(startDate.getFullYear() - 1);
                break;
        }

        const overview = await Sale.aggregate([
            { $match: { saleDate: { $gte: startDate } } },
            {
                $group: {
                    _id: null,
                    totalRevenue: { $sum: '$totalAmount' },
                    totalCost: { $sum: { $multiply: ['$purchasePrice', '$quantity'] } },
                    totalProfit: { $sum: '$profit' },
                    totalQuantitySold: { $sum: '$quantity' },
                    salesCount: { $sum: 1 },
                },
            },
        ]);

        const result = overview[0] || {
            totalRevenue: 0,
            totalCost: 0,
            totalProfit: 0,
            totalQuantitySold: 0,
            salesCount: 0,
        };

        res.json({
            success: true,
            data: {
                period,
                ...result,
                profitMargin:
                    result.totalRevenue > 0
                        ? ((result.totalProfit / result.totalRevenue) * 100).toFixed(2)
                        : 0,
            },
        });
    } catch (error) {
        console.error('Get profit/loss overview error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch profit/loss overview',
        });
    }
};
