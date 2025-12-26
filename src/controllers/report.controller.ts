import { Request, Response } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { Product, Sale, Category } from '../models';

// Generate Stock Report
export const getStockReport = async (req: Request, res: Response): Promise<void> => {
    try {
        const { category, stockStatus } = req.query;
        const filter: Record<string, unknown> = { isActive: true };
        if (category) filter.category = category;

        const products = await Product.find(filter).populate('category', 'name').lean();

        let filteredProducts = products;
        if (stockStatus === 'low') {
            filteredProducts = products.filter((p) => p.stockQuantity <= p.minStockLevel && p.stockQuantity > 0);
        } else if (stockStatus === 'out') {
            filteredProducts = products.filter((p) => p.stockQuantity === 0);
        }

        const summary = {
            totalProducts: filteredProducts.length,
            totalStock: filteredProducts.reduce((sum, p) => sum + p.stockQuantity, 0),
            totalValue: filteredProducts.reduce((sum, p) => sum + p.stockQuantity * p.sellingPrice, 0),
            totalCost: filteredProducts.reduce((sum, p) => sum + p.stockQuantity * p.purchasePrice, 0),
        };

        res.json({ success: true, data: { products: filteredProducts, summary } });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to generate stock report' });
    }
};

// Generate Expiry Report
export const getExpiryReport = async (req: Request, res: Response): Promise<void> => {
    try {
        const today = new Date();
        const products = await Product.find({
            isActive: true,
            expiryDate: { $exists: true },
        }).populate('category', 'name').lean();

        const categorized = {
            expired: products.filter((p) => new Date(p.expiryDate!) < today),
            within7Days: products.filter((p) => {
                const d = new Date(p.expiryDate!);
                return d >= today && d <= new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
            }),
            within30Days: products.filter((p) => {
                const d = new Date(p.expiryDate!);
                const in7 = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
                const in30 = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
                return d > in7 && d <= in30;
            }),
            within60Days: products.filter((p) => {
                const d = new Date(p.expiryDate!);
                const in30 = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
                const in60 = new Date(today.getTime() + 60 * 24 * 60 * 60 * 1000);
                return d > in30 && d <= in60;
            }),
        };

        res.json({ success: true, data: categorized });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to generate expiry report' });
    }
};

// Generate Sales Report
export const getSalesReport = async (req: Request, res: Response): Promise<void> => {
    try {
        const { startDate, endDate } = req.query;
        const filter: Record<string, unknown> = {};

        if (startDate || endDate) {
            filter.saleDate = {};
            if (startDate) (filter.saleDate as any).$gte = new Date(String(startDate));
            if (endDate) (filter.saleDate as any).$lte = new Date(String(endDate));
        }

        const sales = await Sale.find(filter).populate('product', 'name sku category').lean();

        const summary = {
            totalSales: sales.length,
            totalRevenue: sales.reduce((sum, s) => sum + s.totalAmount, 0),
            totalProfit: sales.reduce((sum, s) => sum + s.profit, 0),
            totalQuantity: sales.reduce((sum, s) => sum + s.quantity, 0),
        };

        res.json({ success: true, data: { sales, summary } });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to generate sales report' });
    }
};

// Export to Excel
export const exportToExcel = async (req: Request, res: Response): Promise<void> => {
    try {
        const { type } = req.params;
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet(type.charAt(0).toUpperCase() + type.slice(1) + ' Report');

        if (type === 'stock') {
            const products = await Product.find({ isActive: true }).populate('category', 'name').lean();
            sheet.columns = [
                { header: 'SKU', key: 'sku', width: 15 },
                { header: 'Name', key: 'name', width: 30 },
                { header: 'Category', key: 'category', width: 20 },
                { header: 'Stock', key: 'stock', width: 10 },
                { header: 'Purchase Price', key: 'purchasePrice', width: 15 },
                { header: 'Selling Price', key: 'sellingPrice', width: 15 },
                { header: 'Stock Value', key: 'value', width: 15 },
            ];
            products.forEach((p) => {
                sheet.addRow({
                    sku: p.sku,
                    name: p.name,
                    category: (p.category as any)?.name || 'N/A',
                    stock: p.stockQuantity,
                    purchasePrice: p.purchasePrice,
                    sellingPrice: p.sellingPrice,
                    value: p.stockQuantity * p.sellingPrice,
                });
            });
        } else if (type === 'sales') {
            const sales = await Sale.find().populate('product', 'name sku').lean();
            sheet.columns = [
                { header: 'Date', key: 'date', width: 15 },
                { header: 'Product', key: 'product', width: 30 },
                { header: 'SKU', key: 'sku', width: 15 },
                { header: 'Quantity', key: 'quantity', width: 10 },
                { header: 'Unit Price', key: 'unitPrice', width: 12 },
                { header: 'Total', key: 'total', width: 12 },
                { header: 'Profit', key: 'profit', width: 12 },
            ];
            sales.forEach((s) => {
                sheet.addRow({
                    date: new Date(s.saleDate).toLocaleDateString(),
                    product: (s.product as any)?.name || 'N/A',
                    sku: (s.product as any)?.sku || 'N/A',
                    quantity: s.quantity,
                    unitPrice: s.unitPrice,
                    total: s.totalAmount,
                    profit: s.profit,
                });
            });
        }

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename=${type}-report.xlsx`);
        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to export Excel' });
    }
};

// Export to PDF
export const exportToPdf = async (req: Request, res: Response): Promise<void> => {
    try {
        const { type } = req.params;
        const doc = new PDFDocument({ margin: 50 });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=${type}-report.pdf`);
        doc.pipe(res);

        doc.fontSize(20).text(`${type.charAt(0).toUpperCase() + type.slice(1)} Report`, { align: 'center' });
        doc.moveDown();
        doc.fontSize(10).text(`Generated: ${new Date().toLocaleString()}`, { align: 'center' });
        doc.moveDown(2);

        if (type === 'stock') {
            const products = await Product.find({ isActive: true }).populate('category', 'name').lean();
            doc.fontSize(12);
            products.forEach((p, i) => {
                doc.text(`${i + 1}. ${p.name} (${p.sku})`);
                doc.text(`   Category: ${(p.category as any)?.name || 'N/A'} | Stock: ${p.stockQuantity} | Price: $${p.sellingPrice}`);
                doc.moveDown(0.5);
            });
        } else if (type === 'sales') {
            const sales = await Sale.find().populate('product', 'name sku').sort({ saleDate: -1 }).limit(50).lean();
            doc.fontSize(12);
            sales.forEach((s, i) => {
                doc.text(`${i + 1}. ${(s.product as any)?.name || 'N/A'} - Qty: ${s.quantity}`);
                doc.text(`   Date: ${new Date(s.saleDate).toLocaleDateString()} | Total: $${s.totalAmount} | Profit: $${s.profit}`);
                doc.moveDown(0.5);
            });
        }

        doc.end();
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to export PDF' });
    }
};
