import { Router } from 'express';
import {
    getStockReport,
    getExpiryReport,
    getSalesReport,
    exportToExcel,
    exportToPdf,
} from '../controllers/report.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/stock', getStockReport);
router.get('/expiry', getExpiryReport);
router.get('/sales', getSalesReport);
router.get('/export/excel/:type', exportToExcel);
router.get('/export/pdf/:type', exportToPdf);

export default router;
