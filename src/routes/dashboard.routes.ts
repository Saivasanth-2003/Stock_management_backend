import { Router } from 'express';
import {
    getDashboardStats,
    getExpiryTimeline,
    getCategoryDistribution,
    getStockOverview,
    getRecentActivity,
    getProfitLossOverview,
} from '../controllers/dashboard.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/stats', getDashboardStats);
router.get('/expiry-timeline', getExpiryTimeline);
router.get('/category-distribution', getCategoryDistribution);
router.get('/stock-overview', getStockOverview);
router.get('/recent-activity', getRecentActivity);
router.get('/profit-loss', getProfitLossOverview);

export default router;
