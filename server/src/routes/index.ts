import { Router } from 'express';
import { 
  dataStore, 
  CONFIRMED_DEMO_DONOR_IDS, 
  CONFIRMED_DEMO_USER_IDS, 
  CONFIRMED_DEMO_REQUEST_IDS, 
  CONFIRMED_DEMO_PUBLIC_IDS 
} from '../services/dataStore.js';
import { isDatabaseConnected } from '../config/db.js';
import { DonorProfileModel } from '../models/DonorProfile.js';
import { BloodRequestModel } from '../models/BloodRequest.js';
import { InstitutionModel } from '../models/Institution.js';
import authRoutes from './authRoutes.js';
import donorRoutes from './donorRoutes.js';
import requestRoutes from './requestRoutes.js';
import institutionRoutes from './institutionRoutes.js';
import coordinatorRoutes from './coordinatorRoutes.js';
import adminRoutes from './adminRoutes.js';
import reportRoutes from './reportRoutes.js';
import locationRoutes from './locationRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import institutionRequestRoutes from './institutionRequestRoutes.js';
import memberRoutes from './memberRoutes.js';
import moderatorRoutes from './moderatorRoutes.js';
import contactRequestRoutes from './contactRequestRoutes.js';
import phoneChangeRoutes from './phoneChangeRoutes.js';
import institutionChangeRoutes from './institutionChangeRoutes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/donors', donorRoutes);
router.use('/requests', requestRoutes);
router.use('/institutions', institutionRoutes);
router.use('/coordinators', coordinatorRoutes);
router.use('/coordinator', coordinatorRoutes);
router.use('/admin', adminRoutes);
router.use('/reports', reportRoutes);
router.use('/locations', locationRoutes);
router.use('/notifications', notificationRoutes);
router.use('/institution-requests', institutionRequestRoutes);
router.use(['/institution-change', '/institution-changes'], institutionChangeRoutes);
router.use('/members', memberRoutes);
router.use('/moderators', moderatorRoutes);
router.use('/contact-requests', contactRequestRoutes);
router.use('/phone-change', phoneChangeRoutes);

// Health check endpoint
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    database: isDatabaseConnected() ? 'connected' : 'disconnected',
    platform: 'Bangladesh Blood Donation Platform API',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Live Public Statistics Endpoint (Verified backend data for Web & Mobile)
router.get(['/stats', '/statistics', '/public/stats'], async (req, res) => {
  try {
    let totalDonors = 0;
    let availableDonors = 0;
    let activeRequests = 0;
    let districtsCovered = 0;
    let totalInstitutions = 0;

    if (isDatabaseConnected()) {
      if (dataStore.suppressDemoData) {
        totalDonors = await DonorProfileModel.countDocuments({
          isPubliclyListed: true,
          _id: { $nin: Array.from(CONFIRMED_DEMO_DONOR_IDS) },
          userId: { $nin: Array.from(CONFIRMED_DEMO_USER_IDS) }
        });
        availableDonors = await DonorProfileModel.countDocuments({
          isPubliclyListed: true,
          availabilityStatus: 'available',
          _id: { $nin: Array.from(CONFIRMED_DEMO_DONOR_IDS) },
          userId: { $nin: Array.from(CONFIRMED_DEMO_USER_IDS) }
        });
        activeRequests = await BloodRequestModel.countDocuments({
          status: { $in: ['open', 'partially_fulfilled'] },
          _id: { $nin: Array.from(CONFIRMED_DEMO_REQUEST_IDS) },
          publicId: { $nin: Array.from(CONFIRMED_DEMO_PUBLIC_IDS) }
        });
        const districtList = await DonorProfileModel.distinct('district', {
          isPubliclyListed: true,
          _id: { $nin: Array.from(CONFIRMED_DEMO_DONOR_IDS) },
          userId: { $nin: Array.from(CONFIRMED_DEMO_USER_IDS) }
        });
        districtsCovered = districtList.filter(Boolean).length;
      } else {
        totalDonors = await DonorProfileModel.countDocuments({ isPubliclyListed: true });
        availableDonors = await DonorProfileModel.countDocuments({
          isPubliclyListed: true,
          availabilityStatus: 'available'
        });
        activeRequests = await BloodRequestModel.countDocuments({
          status: { $in: ['open', 'partially_fulfilled'] }
        });
        const districtList = await DonorProfileModel.distinct('district', { isPubliclyListed: true });
        districtsCovered = districtList.filter(Boolean).length;
      }
      totalInstitutions = await InstitutionModel.countDocuments();
    } else if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
      return res.status(503).json({
        success: false,
        code: 'DATABASE_UNAVAILABLE',
        message: 'ডাটাবেজ সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।'
      });
    } else {
      const activeDonors = dataStore.donorProfiles.filter(d => {
        const u = dataStore.findUserByIdSync(d.userId);
        return Boolean(d.isPubliclyListed && u && u.accountStatus === 'active' && u.isActive !== false);
      });

      totalDonors = activeDonors.length;
      availableDonors = activeDonors.filter(d => d.availabilityStatus === 'available').length;
      activeRequests = dataStore.bloodRequests.filter(r => r.status === 'open' || r.status === 'partially_fulfilled').length;
      const uniqueDistricts = new Set(activeDonors.map(d => d.district?.toLowerCase().trim()).filter(Boolean));
      districtsCovered = uniqueDistricts.size;
      totalInstitutions = dataStore.institutions.length;
    }

    res.json({
      success: true,
      stats: {
        totalDonors,
        availableDonors,
        activeRequests,
        districtsCovered: districtsCovered > 0 ? districtsCovered : (totalDonors > 0 ? 1 : 0),
        totalInstitutions
      },
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: 'পরিসংখ্যান লোড করতে ব্যর্থ হয়েছে।'
    });
  }
});

export default router;
