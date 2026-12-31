import { Router } from 'express';
import {
  uploadContract,
  getDashboardSummary,
  getUserContracts,
  getContractById,
  deleteContract,
  downloadContract,
  analyzeContract,
  getContractRisks
} from '../controllers/contract.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { upload } from '../middleware/upload.middleware';
import {
  riskAnalysisRateLimiter,
  uploadRateLimiter,
} from '../middleware/rateLimit.middleware';

const router = Router();

router.use(requireAuth);

router.post('/upload', uploadRateLimiter, upload.single('file'), uploadContract);
router.get('/summary', getDashboardSummary);
router.get('/', getUserContracts);
router.get('/:contractId', getContractById);
router.delete('/:contractId', deleteContract);
router.get('/:contractId/download', downloadContract);
router.post('/:contractId/analyze', riskAnalysisRateLimiter, analyzeContract);
router.get('/:contractId/risks', getContractRisks);

export default router;
