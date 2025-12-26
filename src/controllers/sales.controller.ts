import { Request, Response } from 'express';
import { Sale, Product, Notification } from '../models';
import mongoose from 'mongoose';

// Record a sale
export const recordSale = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { productId, quantity, unitPrice, notes } = req.body;

        const product = await Product.findById(productId);

        if (!product) {
            res.status(404).json({
                success: false,
                message: 'Product not found',
            });
            return;
        }

        if (product.stockQuantity < quantity) {
            res.status(400).json({
                success: false,
                message: `Insufficient stock. Available: ${product.stockQuantity}, Requested: ${quantity}`,
                data: {
                    availableStock: product.stockQuantity,
                    requestedQuantity: quantity,
                },
            });
            return;
        }

        const salePrice = unitPrice || product.sellingPrice;
        const totalAmount = salePrice * quantity;
        const totalCost = product.purchasePrice * quantity;
        const profit = totalAmount - totalCost;

        // Create sale record
        const sale = await Sale.create({
            product: productId,
            quantity,
            unitPrice: salePrice,
            totalAmount,
            purchasePrice: product.purchasePrice,
            profit,
            notes,
        });

        // Update product stock and total sold
        const previousStock = product.stockQuantity;
        product.stockQuantity -= quantity;
        product.totalSold += quantity;
        await product.save();

        // Check for low stock notification
        if (product.stockQuantity <= product.minStockLevel) {
            await Notification.create({
                type: 'low_stock',
                priority: product.stockQuantity === 0 ? 'critical' : 'high',
                title: 'Low Stock Alert',
                message: `${product.name} (${product.sku}) is running low. Current stock: ${product.stockQuantity}`,
                product: product._id,
            });
        }

        res.status(201).json({
            success: true,
            message: 'Sale recorded successfully',
            data: {
                sale,
                summary: {
                    productName: product.name,
                    sku: product.sku,
                    soldQuantity: quantity,
                    unitPrice: salePrice,
                    totalAmount,
                    profit,
                    previousStock,
                    remainingStock: product.stockQuantity,
                },
            },
        });
    } catch (error) {
        console.error('Record sale error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to record sale',
        });
    }
};

// Get all sales with filters
export const getAllSales = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const {
            product,
            startDate,
            endDate,
            sortBy = 'saleDate',
            sortOrder = 'desc',
            page = '1',
            limit = '20',
        } = req.query;

        const filter: Record<string, unknown> = {};

        if (product) filter.product = product;

        if (startDate || endDate) {
            filter.saleDate = {};
            if (startDate) (filter.saleDate as Record<string, Date>).$gte = new Date(String(startDate));
            if (endDate) (filter.saleDate as Record<string, Date>).$lte = new Date(String(endDate));
        }

        const sortField = String(sortBy);
        const sortDir = sortOrder === 'asc' ? 1 : -1;

        const pageNum = parseInt(String(page), 10);
        const limitNum = parseInt(String(limit), 10);
        const skip = (pageNum - 1) * limitNum;

        const [sales, total] = await Promise.all([
            Sale.find(filter)
                .populate('product', 'name sku category')
                .sort({ [sortField]: sortDir })
                .skip(skip)
                .limit(limitNum),
            Sale.countDocuments(filter),
        ]);

        res.json({
            success: true,
            data: sales,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total,
                pages: Math.ceil(total / limitNum),
            },
        });
    } catch (error) {
        console.error('Get sales error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch sales',
        });
    }
};

// Get sale by ID
export const getSaleById = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const sale = await Sale.findById(req.params.id).populate(
            'product',
            'name sku category sellingPrice'
        );

        if (!sale) {
            res.status(404).json({
                success: false,
                message: 'Sale not found',
            });
            return;
        }

        res.json({
            success: true,
            data: sale,
        });
    } catch (error) {
        console.error('Get sale error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch sale',
        });
    }
};

// Get sales summary
export const getSalesSummary = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { period = 'today' } = req.query;

        let startDate = new Date();
        startDate.setHours(0, 0, 0, 0);

        switch (period) {
            case 'today':
                break;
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

        const summary = await Sale.aggregate([
            { $match: { saleDate: { $gte: startDate } } },
            {
                $group: {
                    _id: null,
                    totalSales: { $sum: 1 },
                    totalRevenue: { $sum: '$totalAmount' },
                    totalProfit: { $sum: '$profit' },
                    totalQuantity: { $sum: '$quantity' },
                    avgOrderValue: { $avg: '$totalAmount' },
                },
            },
        ]);

        const result = summary[0] || {
            totalSales: 0,
            totalRevenue: 0,
            totalProfit: 0,
            totalQuantity: 0,
            avgOrderValue: 0,
        };

        res.json({
            success: true,
            data: {
                period,
                ...result,
            },
        });
    } catch (error) {
        console.error('Get sales summary error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch sales summary',
        });
    }
};

// Get top selling products
export const getTopSellingProducts = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { limit = '10', period = 'month' } = req.query;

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

        const topProducts = await Sale.aggregate([
            { $match: { saleDate: { $gte: startDate } } },
            {
                $group: {
                    _id: '$product',
                    totalQuantity: { $sum: '$quantity' },
                    totalRevenue: { $sum: '$totalAmount' },
                    totalProfit: { $sum: '$profit' },
                    salesCount: { $sum: 1 },
                },
            },
            { $sort: { totalQuantity: -1 } },
            { $limit: parseInt(String(limit), 10) },
            {
                $lookup: {
                    from: 'products',
                    localField: '_id',
                    foreignField: '_id',
                    as: 'product',
                },
            },
            { $unwind: '$product' },
            {
                $project: {
                    _id: 0,
                    productId: '$_id',
                    productName: '$product.name',
                    sku: '$product.sku',
                    totalQuantity: 1,
                    totalRevenue: 1,
                    totalProfit: 1,
                    salesCount: 1,
                },
            },
        ]);

        res.json({
            success: true,
            data: topProducts,
        });
    } catch (error) {
        console.error('Get top selling products error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch top selling products',
        });
    }
};

// Get slow moving products
export const getSlowMovingProducts = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { limit = '10', days = '30' } = req.query;

        const startDate = new Date();
        startDate.setDate(startDate.getDate() - parseInt(String(days), 10));

        // Get products with sales in the period
        const productsWithSales = await Sale.aggregate([
            { $match: { saleDate: { $gte: startDate } } },
            {
                $group: {
                    _id: '$product',
                    totalQuantity: { $sum: '$quantity' },
                },
            },
        ]);

        const productIdsWithSales = productsWithSales.map((p) => p._id);

        // Find products with low or no sales
        const slowProducts = await Product.find({
            isActive: true,
            stockQuantity: { $gt: 0 },
        })
            .populate('category', 'name')
            .lean();

        const slowWithSales = slowProducts.map((product) => {
            const salesData = productsWithSales.find(
                (s) => s._id.toString() === product._id.toString()
            );
            return {
                ...product,
                totalSoldInPeriod: salesData?.totalQuantity || 0,
                daysInStock: Math.ceil(
                    (Date.now() - new Date(product.createdAt).getTime()) /
                    (1000 * 60 * 60 * 24)
                ),
            };
        });

        // Sort by sales (ascending) and take limit
        const sorted = slowWithSales
            .sort((a, b) => a.totalSoldInPeriod - b.totalSoldInPeriod)
            .slice(0, parseInt(String(limit), 10));

        res.json({
            success: true,
            data: sorted,
        });
    } catch (error) {
        console.error('Get slow moving products error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch slow moving products',
        });
    }
};

// Get daily sales chart data
export const getDailySalesChart = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { days = '30' } = req.query;

        const startDate = new Date();
        startDate.setDate(startDate.getDate() - parseInt(String(days), 10));
        startDate.setHours(0, 0, 0, 0);

        const dailySales = await Sale.aggregate([
            { $match: { saleDate: { $gte: startDate } } },
            {
                $group: {
                    _id: {
                        year: { $year: '$saleDate' },
                        month: { $month: '$saleDate' },
                        day: { $dayOfMonth: '$saleDate' },
                    },
                    revenue: { $sum: '$totalAmount' },
                    profit: { $sum: '$profit' },
                    quantity: { $sum: '$quantity' },
                    count: { $sum: 1 },
                },
            },
            { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } },
        ]);

        // Format for chart
        const chartData = dailySales.map((day) => ({
            date: `${day._id.year}-${String(day._id.month).padStart(2, '0')}-${String(day._id.day).padStart(2, '0')}`,
            revenue: day.revenue,
            profit: day.profit,
            quantity: day.quantity,
            orders: day.count,
        }));

        res.json({
            success: true,
            data: chartData,
        });
    } catch (error) {
        console.error('Get daily sales chart error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch daily sales data',
        });
    }
};
