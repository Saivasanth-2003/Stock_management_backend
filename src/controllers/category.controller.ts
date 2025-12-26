import { Request, Response } from 'express';
import { Category, Product } from '../models';

// Get all categories
export const getAllCategories = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { active } = req.query;

        const filter: Record<string, unknown> = {};
        if (active === 'true') filter.isActive = true;
        if (active === 'false') filter.isActive = false;

        const categories = await Category.find(filter).sort({ name: 1 });

        res.json({
            success: true,
            data: categories,
            count: categories.length,
        });
    } catch (error) {
        console.error('Get categories error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch categories',
        });
    }
};

// Get category by ID
export const getCategoryById = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const category = await Category.findById(req.params.id);

        if (!category) {
            res.status(404).json({
                success: false,
                message: 'Category not found',
            });
            return;
        }

        res.json({
            success: true,
            data: category,
        });
    } catch (error) {
        console.error('Get category error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch category',
        });
    }
};

// Create category
export const createCategory = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { name, description } = req.body;

        const existingCategory = await Category.findOne({
            name: { $regex: new RegExp(`^${name}$`, 'i') }
        });

        if (existingCategory) {
            res.status(400).json({
                success: false,
                message: 'Category with this name already exists',
            });
            return;
        }

        const category = await Category.create({
            name,
            description,
        });

        res.status(201).json({
            success: true,
            message: 'Category created successfully',
            data: category,
        });
    } catch (error) {
        console.error('Create category error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create category',
        });
    }
};

// Update category
export const updateCategory = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const { name, description, isActive } = req.body;

        const category = await Category.findById(req.params.id);

        if (!category) {
            res.status(404).json({
                success: false,
                message: 'Category not found',
            });
            return;
        }

        // Check for duplicate name
        if (name && name !== category.name) {
            const existingCategory = await Category.findOne({
                name: { $regex: new RegExp(`^${name}$`, 'i') },
                _id: { $ne: category._id },
            });

            if (existingCategory) {
                res.status(400).json({
                    success: false,
                    message: 'Category with this name already exists',
                });
                return;
            }
        }

        if (name) category.name = name;
        if (description !== undefined) category.description = description;
        if (isActive !== undefined) category.isActive = isActive;

        await category.save();

        res.json({
            success: true,
            message: 'Category updated successfully',
            data: category,
        });
    } catch (error) {
        console.error('Update category error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update category',
        });
    }
};

// Delete category
export const deleteCategory = async (
    req: Request,
    res: Response
): Promise<void> => {
    try {
        const category = await Category.findById(req.params.id);

        if (!category) {
            res.status(404).json({
                success: false,
                message: 'Category not found',
            });
            return;
        }

        // Check if category has products
        const productCount = await Product.countDocuments({ category: category._id });

        if (productCount > 0) {
            res.status(400).json({
                success: false,
                message: `Cannot delete category with ${productCount} products. Move or delete products first.`,
            });
            return;
        }

        await category.deleteOne();

        res.json({
            success: true,
            message: 'Category deleted successfully',
        });
    } catch (error) {
        console.error('Delete category error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete category',
        });
    }
};

// Get category stats
export const getCategoryStats = async (
    _req: Request,
    res: Response
): Promise<void> => {
    try {
        const stats = await Product.aggregate([
            { $match: { isActive: true } },
            {
                $group: {
                    _id: '$category',
                    productCount: { $sum: 1 },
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
                    categoryName: '$category.name',
                    productCount: 1,
                    totalStock: 1,
                    totalValue: 1,
                },
            },
            { $sort: { totalValue: -1 } },
        ]);

        res.json({
            success: true,
            data: stats,
        });
    } catch (error) {
        console.error('Get category stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch category stats',
        });
    }
};
