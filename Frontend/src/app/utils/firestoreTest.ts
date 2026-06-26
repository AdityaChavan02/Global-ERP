import { app } from '@/config/firebase';
import { getFirestore } from 'firebase/firestore';
const db = getFirestore(app);
import {
    collection,
    addDoc,
    getDocs,
    query,
    where,
    doc,
    updateDoc,
    deleteDoc,
    getDoc
} from 'firebase/firestore';

// Example: Add a vendor to Firestore
export const addVendorToFirestore = async (vendorData: any) => {
    try {
        const docRef = await addDoc(collection(db, 'vendors'), {
            ...vendorData,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        });
        console.log('✅ Vendor added to Firestore with ID:', docRef.id);
        return { id: docRef.id, ...vendorData };
    } catch (error) {
        console.error('❌ Error adding vendor to Firestore:', error);
        throw error;
    }
};

// Example: Get all vendors from Firestore
export const getVendorsFromFirestore = async () => {
    try {
        const querySnapshot = await getDocs(collection(db, 'vendors'));
        const vendors: any[] = [];
        querySnapshot.forEach((doc) => {
            vendors.push({ id: doc.id, ...doc.data() });
        });
        console.log(`✅ Retrieved ${vendors.length} vendors from Firestore`);
        return vendors;
    } catch (error) {
        console.error('❌ Error getting vendors from Firestore:', error);
        throw error;
    }
};

// Example: Get active vendors
export const getActiveVendors = async () => {
    try {
        const q = query(collection(db, 'vendors'), where('status', '==', 'active'));
        const querySnapshot = await getDocs(q);
        const vendors: any[] = [];
        querySnapshot.forEach((doc) => {
            vendors.push({ id: doc.id, ...doc.data() });
        });
        console.log(`✅ Retrieved ${vendors.length} active vendors from Firestore`);
        return vendors;
    } catch (error) {
        console.error('❌ Error getting active vendors:', error);
        throw error;
    }
};

// Example: Get a single vendor by ID
export const getVendorById = async (vendorId: string) => {
    try {
        const docRef = doc(db, 'vendors', vendorId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            console.log('✅ Vendor found:', docSnap.id);
            return { id: docSnap.id, ...docSnap.data() };
        } else {
            console.log('❌ No vendor found with ID:', vendorId);
            return null;
        }
    } catch (error) {
        console.error('❌ Error getting vendor:', error);
        throw error;
    }
};

// Example: Update a vendor
export const updateVendorInFirestore = async (vendorId: string, updates: any) => {
    try {
        const docRef = doc(db, 'vendors', vendorId);
        await updateDoc(docRef, {
            ...updates,
            updatedAt: new Date().toISOString()
        });
        console.log('✅ Vendor updated:', vendorId);
        return true;
    } catch (error) {
        console.error('❌ Error updating vendor:', error);
        throw error;
    }
};

// Example: Delete a vendor
export const deleteVendorFromFirestore = async (vendorId: string) => {
    try {
        await deleteDoc(doc(db, 'vendors', vendorId));
        console.log('✅ Vendor deleted:', vendorId);
        return true;
    } catch (error) {
        console.error('❌ Error deleting vendor:', error);
        throw error;
    }
};

// Test function to verify Firestore connection
export const testFirestoreConnection = async () => {
    try {
        console.log('🔥 Testing Firestore connection...');

        // Add a test document
        const testDoc = await addDoc(collection(db, 'test'), {
            message: 'Hello from Global-ERP!',
            timestamp: new Date().toISOString()
        });
        console.log('✅ Test document created:', testDoc.id);

        // Read it back
        const docSnap = await getDoc(testDoc);
        if (docSnap.exists()) {
            console.log('✅ Test document data:', docSnap.data());
        }

        // Clean up
        await deleteDoc(testDoc);
        console.log('✅ Test document deleted');

        console.log('🎉 Firestore connection test passed!');
        return true;
    } catch (error) {
        console.error('❌ Firestore connection test failed:', error);
        return false;
    }
};
