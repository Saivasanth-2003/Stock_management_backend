import { Request, Response } from 'express';
import { Product, Category, Sale, Notification } from '../models';

// Get all products with filters
export const getAllProducts = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const {
            category,
            search,
            stockStatus,
            expiryStatus,
            sortBy = 'createdAt',
            sortOrder = 'desc',
            page = '1',
            limit = '20',
        } = req.query;

        const filter: Record<string, unknown> = { isActive: true };

        if (category) filter.category = category;

        if (search) {
            filter.$or = [
                { name: { $regex: search, $options: 'i' } },
                { sku: { $regex: search, $options: 'i' } },
                { supplier: { $regex: search, $options: 'i' } },
            ];
        }

        // Build query
        let query = Product.find(filter).populate('category', 'name');

        // Sorting
        const sortField = String(sortBy);
        const sortDir = sortOrder === 'asc' ? 1 : -1;
        query = query.sort({ [sortField]: sortDir });

        // Pagination
        const pageNum = parseInt(String(page), 10);
        const limitNum = parseInt(String(limit), 10);
        const skip = (pageNum - 1) * limitNum;
        query = query.skip(skip).limit(limitNum);

        const [products, total] = await Promise.all([
            query.exec(),
            Product.countDocuments(filter),
        ]);

        // Filter by stock/expiry status after fetching (virtual fields)
        let filteredProducts = products;

        if (stockStatus) {
            filteredProducts = filteredProducts.filter(
                (p) => p.stockStatus === stockStatus
            );
        }

        if (expiryStatus) {
            filteredProducts = filteredProducts.filter(
                (p) => p.expiryStatus === expiryStatus
            );
        }

        res.json({
            success: true,
            data: filteredProducts,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total,
                pages: Math.ceil(total / limitNum),
            },
        });
    } catch (error) {
        console.error('Get products error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch products',
        });
    }
};

// Get product by ID
export const getProductById = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const product = await Product.findById(req.params.id).populate(
            'category',
            'name'
        );

        if (!product) {
            res.status(404).json({
                success: false,
                message: 'Product not found',
            });
            return;
        }

        // Get recent sales for this product
        const recentSales = await Sale.find({ product: product._id })
            .sort({ saleDate: -1 })
            .limit(10);

        res.json({
            success: true,
            data: {
                ...product.toObject(),
                recentSales,
            },
        });
    } catch (error) {
        console.error('Get product error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch product',
        });
    }
};

// Create product
export const createProduct = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const {
            name,
            sku,
            category,
            stockQuantity,
            purchasePrice,
            sellingPrice,
            expiryDate,
            supplier,
            minStockLevel,
            description,
            imageUrl,
        } = req.body;

        // Check if SKU exists
        const existingSku = await Product.findOne({ sku: sku.toUpperCase() });
        if (existingSku) {
            res.status(400).json({
                success: false,
                message: 'Product with this SKU already exists',
            });
            return;
        }

        // Validate category exists
        const categoryDoc = await Category.findById(category);
        if (!categoryDoc) {
            res.status(400).json({
                success: false,
                message: 'Invalid category',
            });
            return;
        }

        const product = await Product.create({
            name,
            sku: sku.toUpperCase(),
            category,
            stockQuantity: stockQuantity || 0,
            purchasePrice,
            sellingPrice,
            expiryDate: expiryDate ? new Date(expiryDate) : undefined,
            supplier,
            minStockLevel: minStockLevel || 10,
            description,
            imageUrl,
            lastRestocked: stockQuantity > 0 ? new Date() : undefined,
        });

        // Update category product count
        await Category.findByIdAndUpdate(category, { $inc: { productCount: 1 } });

        const populatedProduct = await Product.findById(product._id).populate(
            'category',
            'name'
        );

        res.status(201).json({
            success: true,
            message: 'Product created successfully',
            data: populatedProduct,
        });
    } catch (error) {
        console.error('Create product error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create product',
        });
    }
};

// Update product
export const updateProduct = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const product = await Product.findById(req.params.id);

        if (!product) {
            res.status(404).json({
                success: false,
                message: 'Product not found',
            });
            return;
        }

        const {
            name,
            sku,
            category,
            stockQuantity,
            purchasePrice,
            sellingPrice,
            expiryDate,
            supplier,
            minStockLevel,
            description,
            imageUrl,
            isActive,
        } = req.body;

        // Check for duplicate SKU
        if (sku && sku.toUpperCase() !== product.sku) {
            const existingSku = await Product.findOne({
                sku: sku.toUpperCase(),
                _id: { $ne: product._id },
            });
            if (existingSku) {
                res.status(400).json({
                    success: false,
                    message: 'Product with this SKU already exists',
                });
                return;
            }
        }

        // Update category counts if category changed
        if (category && category !== product.category.toString()) {
            const newCategory = await Category.findById(category);
            if (!newCategory) {
                res.status(400).json({
                    success: false,
                    message: 'Invalid category',
                });
                return;
            }
            await Category.findByIdAndUpdate(product.category, {
                $inc: { productCount: -1 },
            });
            await Category.findByIdAndUpdate(category, {
                $inc: { productCount: 1 },
            });
        }

        // Track stock restocking
        const isRestocking =
            stockQuantity !== undefined && stockQuantity > product.stockQuantity;

        // Update fields
        if (name) product.name = name;
        if (sku) product.sku = sku.toUpperCase();
        if (category) product.category = category;
        if (stockQuantity !== undefined) product.stockQuantity = stockQuantity;
        if (purchasePrice !== undefined) product.purchasePrice = purchasePrice;
        if (sellingPrice !== undefined) product.sellingPrice = sellingPrice;
        if (expiryDate !== undefined)
            product.expiryDate = expiryDate ? new Date(expiryDate) : undefined;
        if (supplier !== undefined) product.supplier = supplier;
        if (minStockLevel !== undefined) product.minStockLevel = minStockLevel;
        if (description !== undefined) product.description = description;
        if (imageUrl !== undefined) product.imageUrl = imageUrl;
        if (isActive !== undefined) product.isActive = isActive;
        if (isRestocking) product.lastRestocked = new Date();

        await product.save();

        const populatedProduct = await Product.findById(product._id).populate(
            'category',
            'name'
        );

        res.json({
            success: true,
            message: 'Product updated successfully',
            data: populatedProduct,
        });
    } catch (error) {
        console.error('Update product error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update product',
        });
    }
};

// Delete product
export const deleteProduct = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const product = await Product.findById(req.params.id);

        if (!product) {
            res.status(404).json({
                success: false,
                message: 'Product not found',
            });
            return;
        }

        // Update category count
        await Category.findByIdAndUpdate(product.category, {
            $inc: { productCount: -1 },
        });

        await product.deleteOne();

        res.json({
            success: true,
            message: 'Product deleted successfully',
        });
    } catch (error) {
        console.error('Delete product error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete product',
        });
    }
};

// Get products by expiry status
export const getProductsByExpiry = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { status } = req.params;

        const today = new Date();
        let dateFilter: Record<string, unknown> = {};

        switch (status) {
            case 'expired':
                dateFilter = { expiryDate: { $lt: today } };
                break;
            case '7days':
                const in7Days = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
                dateFilter = { expiryDate: { $gte: today, $lte: in7Days } };
                break;
            case '30days':
                const in30Days = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
                dateFilter = { expiryDate: { $gte: today, $lte: in30Days } };
                break;
            case '60days':
                const in60Days = new Date(today.getTime() + 60 * 24 * 60 * 60 * 1000);
                dateFilter = { expiryDate: { $gte: today, $lte: in60Days } };
                break;
            default:
                res.status(400).json({
                    success: false,
                    message: 'Invalid expiry status. Use: expired, 7days, 30days, 60days',
                });
                return;
        }

        const products = await Product.find({
            isActive: true,
            expiryDate: { $exists: true },
            ...dateFilter,
        })
            .populate('category', 'name')
            .sort({ expiryDate: 1 });

        res.json({
            success: true,
            data: products,
            count: products.length,
        });
    } catch (error) {
        console.error('Get products by expiry error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch products',
        });
    }
};

// Get low stock products
export const getLowStockProducts = async (
    _req: Request,
    res: Response
): Promise<void> => {
    try {
        const products = await Product.find({
            isActive: true,
            $expr: { $lte: ['$stockQuantity', '$minStockLevel'] },
        })
            .populate('category', 'name')
            .sort({ stockQuantity: 1 });

        res.json({
            success: true,
            data: products,
            count: products.length,
        });
    } catch (error) {
        console.error('Get low stock products error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch low stock products',
        });
    }
};

// Update stock (restock)
export const updateStock = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { productId, quantity, type } = req.body;

        const product = await Product.findById(productId);

        if (!product) {
            res.status(404).json({
                success: false,
                message: 'Product not found',
            });
            return;
        }

        if (type === 'add') {
            product.stockQuantity += quantity;
            product.lastRestocked = new Date();
        } else if (type === 'subtract') {
            if (product.stockQuantity < quantity) {
                res.status(400).json({
                    success: false,
                    message: 'Insufficient stock',
                });
                return;
            }
            product.stockQuantity -= quantity;
        } else if (type === 'set') {
            product.stockQuantity = quantity;
        }

        await product.save();

        // Check and create low stock notification
        if (product.stockQuantity <= product.minStockLevel) {
            await Notification.create({
                type: 'low_stock',
                priority: product.stockQuantity === 0 ? 'critical' : 'high',
                title: 'Low Stock Alert',
                message: `${product.name} (${product.sku}) is running low. Current stock: ${product.stockQuantity}`,
                product: product._id,
            });
        }

        const populatedProduct = await Product.findById(product._id).populate(
            'category',
            'name'
        );

        res.json({
            success: true,
            message: 'Stock updated successfully',
            data: populatedProduct,
        });
    } catch (error) {
        console.error('Update stock error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update stock',
        });
    }
};

// Record wastage
export const recordWastage = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { productId, quantity, reason } = req.body;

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
                message: 'Wastage quantity exceeds available stock',
            });
            return;
        }

        product.stockQuantity -= quantity;
        await product.save();

        // Create notification for wastage
        await Notification.create({
            type: 'system',
            priority: 'medium',
            title: 'Wastage Recorded',
            message: `${quantity} units of ${product.name} (${product.sku}) recorded as wastage. Reason: ${reason || 'Not specified'}`,
            product: product._id,
        });

        res.json({
            success: true,
            message: 'Wastage recorded successfully',
            data: {
                product: product.name,
                sku: product.sku,
                wastageQuantity: quantity,
                remainingStock: product.stockQuantity,
            },
        });
    } catch (error) {
        console.error('Record wastage error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to record wastage',
        });
    }
};
