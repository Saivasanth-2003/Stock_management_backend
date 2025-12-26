import { Router } from 'express';
import {
    recordSale,
    getAllSales,
    getSaleById,
    getSalesSummary,
    getTopSellingProducts,
    getSlowMovingProducts,
    getDailySalesChart,
} from '../controllers/sales.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/', getAllSales);
router.get('/summary', getSalesSummary);
router.get('/top-products', getTopSellingProducts);
router.get('/slow-products', getSlowMovingProducts);
router.get('/chart/daily', getDailySalesChart);
router.get('/:id', getSaleById);
router.post('/', recordSale);

export default router;
