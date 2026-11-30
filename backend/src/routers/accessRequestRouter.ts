import { Router } from 'express';

import { requestAccess } from '../controllers/accessRequestController.js';

const router = Router();

// Sem autenticacao: quem pede acesso ainda nao tem conta.
router.post('/', requestAccess);

export default router;
