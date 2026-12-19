import { Router } from 'express';

import {
  register,
  login,
  refreshAccessToken,
  logout,
} from '../controllers/auth.controller';

import { requireAuth } from '../middleware/auth.middleware';
import { authRateLimiter } from '../middleware/rateLimit.middleware';

const router = Router();

router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, login);
router.post('/refresh', authRateLimiter, refreshAccessToken);

// Protect logout with access-token authentication
router.post('/logout', authRateLimiter, requireAuth, logout);

export default router;