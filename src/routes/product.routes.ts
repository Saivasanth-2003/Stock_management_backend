import { Router } from 'express';
import {
    getAllProducts,
    getProductById,
    createProduct,
    updateProduct,
    deleteProduct,
    getProductsByExpiry,
    getLowStockProducts,
    updateStock,
    recordWastage,
} from '../controllers/product.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/', getAllProducts);
router.get('/low-stock', getLowStockProducts);
router.get('/expiry/:status', getProductsByExpiry);
router.get('/:id', getProductById);
router.post('/', createProduct);
router.put('/:id', updateProduct);
router.delete('/:id', deleteProduct);
router.post('/stock/update', updateStock);
router.post('/stock/wastage', recordWastage);

export default router;
