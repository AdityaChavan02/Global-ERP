import { Router } from 'express';
import { db } from '../config/firebase-admin';

const router = Router();

// Test Firestore connection
router.get('/firestore/test', async (req, res) => {
    try {
        console.log('🔥 Testing Firestore connection from backend...');

        // Add a test document
        const testRef = await db.collection('backend_test').add({
            message: 'Hello from Backend!',
            timestamp: new Date().toISOString()
        });

        console.log('✅ Test document created:', testRef.id);

        // Read it back
        const doc = await testRef.get();
        const data = doc.data();

        // Clean up
        await testRef.delete();
        console.log('✅ Test document deleted');

        res.json({
            success: true,
            message: 'Firestore connection test passed!',
            testData: data
        });
    } catch (error: any) {
        console.error('❌ Firestore connection test failed:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Get all vendors from Firestore
router.get('/firestore/vendors', async (req, res) => {
    try {
        const snapshot = await db.collection('vendors').get();
        const vendors = snapshot.docs.map((doc: any) => ({
            id: doc.id,
            ...doc.data()
        }));

        res.json({
            success: true,
            count: vendors.length,
            vendors
        });
    } catch (error: any) {
        console.error('❌ Error getting vendors:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Add a vendor to Firestore
router.post('/firestore/vendors', async (req, res) => {
    try {
        const vendorData = {
            ...req.body,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        const docRef = await db.collection('vendors').add(vendorData);

        res.json({
            success: true,
            id: docRef.id,
            vendor: vendorData
        });
    } catch (error: any) {
        console.error('❌ Error adding vendor:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Get vendor by ID
router.get('/firestore/vendors/:id', async (req, res) => {
    try {
        const doc = await db.collection('vendors').doc(req.params.id).get();

        if (!doc.exists) {
            return res.status(404).json({
                success: false,
                error: 'Vendor not found'
            });
        }

        res.json({
            success: true,
            vendor: {
                id: doc.id,
                ...doc.data()
            }
        });
    } catch (error: any) {
        console.error('❌ Error getting vendor:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Update vendor
router.put('/firestore/vendors/:id', async (req, res) => {
    try {
        const updates = {
            ...req.body,
            updatedAt: new Date().toISOString()
        };

        await db.collection('vendors').doc(req.params.id).update(updates);

        res.json({
            success: true,
            message: 'Vendor updated successfully'
        });
    } catch (error: any) {
        console.error('❌ Error updating vendor:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Delete vendor
router.delete('/firestore/vendors/:id', async (req, res) => {
    try {
        await db.collection('vendors').doc(req.params.id).delete();

        res.json({
            success: true,
            message: 'Vendor deleted successfully'
        });
    } catch (error: any) {
        console.error('❌ Error deleting vendor:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

export default router;
