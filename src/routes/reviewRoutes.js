const router = require('express').Router();
const { authenticateToken, authorizeRoles } = require('../middlewares/authMiddleware');
const { rateLimit } = require('express-rate-limit');
const { handle } = require('../controllers/reviewController');
router.post('/',rateLimit({windowMs:60000,max:10,standardHeaders:true,legacyHeaders:false}),handle);
router.use(authenticateToken,authorizeRoles('admin','super_admin'));
router.get('/',handle);
router.patch('/:id',handle);
module.exports = router;
