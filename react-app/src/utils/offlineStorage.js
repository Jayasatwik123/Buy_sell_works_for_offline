/**
 * IndexedDB wrapper for offline storage
 * Handles pending product uploads and offline data management
 */

const DB_NAME = 'SellBuyDB';
const DB_VERSION = 1;
const STORE_NAME = 'pendingProducts';

/**
 * Open IndexedDB connection
 */
export const openDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      console.error('IndexedDB error:', request.error);
      reject(request.error);
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // Create object store for pending products
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const objectStore = db.createObjectStore(STORE_NAME, {
          keyPath: 'pendingId',
        });

        // Create indexes
        objectStore.createIndex('timestamp', 'timestamp', { unique: false });
        objectStore.createIndex('userId', 'userId', { unique: false });
        objectStore.createIndex('syncStatus', 'syncStatus', { unique: false });
        
        console.log('IndexedDB object store created');
      }
    };
  });
};

/**
 * Convert File to Base64 for storage
 */
export const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve(null);
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = (error) => reject(error);
  });
};

/**
 * Convert Base64 back to File
 */
export const base64ToFile = (base64String, filename, mimeType) => {
  if (!base64String) return null;

  const arr = base64String.split(',');
  const mime = mimeType || arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);

  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }

  return new File([u8arr], filename, { type: mime });
};

/**
 * Save product offline
 */
export const saveProductOffline = async (productData) => {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    // Generate unique pending ID
    const pendingId = `offline_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const offlineProduct = {
      pendingId,
      ...productData,
      syncStatus: 'pending',
      attempts: 0,
      lastAttempt: null,
      error: null,
      createdAt: Date.now(),
    };

    const request = store.add(offlineProduct);

    return new Promise((resolve, reject) => {
      request.onsuccess = () => {
        console.log('Product saved offline:', pendingId);
        resolve(pendingId);
      };
      request.onerror = () => {
        console.error('Failed to save offline:', request.error);
        reject(request.error);
      };
    });
  } catch (error) {
    console.error('Error saving product offline:', error);
    throw error;
  }
};

/**
 * Get all pending products
 */
export const getPendingProducts = async (userId = null) => {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);

    return new Promise((resolve, reject) => {
      const request = store.getAll();

      request.onsuccess = () => {
        let products = request.result;
        
        // Filter by userId if provided
        if (userId) {
          products = products.filter((p) => p.userId === userId);
        }

        // Sort by timestamp (newest first)
        products.sort((a, b) => b.timestamp - a.timestamp);
        
        resolve(products);
      };

      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('Error getting pending products:', error);
    return [];
  }
};

/**
 * Get single pending product by ID
 */
export const getPendingProduct = async (pendingId) => {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);

    return new Promise((resolve, reject) => {
      const request = store.get(pendingId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('Error getting pending product:', error);
    return null;
  }
};

/**
 * Update pending product status
 */
export const updateProductStatus = async (pendingId, updates) => {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    // Get existing product
    const getRequest = store.get(pendingId);

    return new Promise((resolve, reject) => {
      getRequest.onsuccess = () => {
        const product = getRequest.result;
        
        if (!product) {
          reject(new Error('Product not found'));
          return;
        }

        // Update product
        const updatedProduct = { ...product, ...updates };
        const updateRequest = store.put(updatedProduct);

        updateRequest.onsuccess = () => resolve(updatedProduct);
        updateRequest.onerror = () => reject(updateRequest.error);
      };

      getRequest.onerror = () => reject(getRequest.error);
    });
  } catch (error) {
    console.error('Error updating product status:', error);
    throw error;
  }
};

/**
 * Delete pending product
 */
export const deletePendingProduct = async (pendingId) => {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    return new Promise((resolve, reject) => {
      const request = store.delete(pendingId);
      request.onsuccess = () => {
        console.log('Pending product deleted:', pendingId);
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('Error deleting pending product:', error);
    throw error;
  }
};

/**
 * Get pending products count
 */
export const getPendingCount = async (userId = null) => {
  const products = await getPendingProducts(userId);
  return products.filter((p) => p.syncStatus === 'pending').length;
};

/**
 * Clear all synced products (cleanup)
 */
export const clearSyncedProducts = async () => {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const index = store.index('syncStatus');

    return new Promise((resolve, reject) => {
      const request = index.openCursor(IDBKeyRange.only('synced'));

      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        } else {
          resolve();
        }
      };

      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('Error clearing synced products:', error);
  }
};

/**
 * Get storage usage info
 */
export const getStorageInfo = async () => {
  if ('storage' in navigator && 'estimate' in navigator.storage) {
    try {
      const estimate = await navigator.storage.estimate();
      const usageInMB = (estimate.usage / 1024 / 1024).toFixed(2);
      const quotaInMB = (estimate.quota / 1024 / 1024).toFixed(2);
      const percentUsed = ((estimate.usage / estimate.quota) * 100).toFixed(2);

      return {
        usage: usageInMB,
        quota: quotaInMB,
        percentUsed: percentUsed,
      };
    } catch (error) {
      console.error('Error getting storage info:', error);
    }
  }
  return null;
};

/**
 * Check if storage is available
 */
export const isStorageAvailable = () => {
  try {
    return 'indexedDB' in window;
  } catch (error) {
    return false;
  }
};

export default {
  openDB,
  fileToBase64,
  base64ToFile,
  saveProductOffline,
  getPendingProducts,
  getPendingProduct,
  updateProductStatus,
  deletePendingProduct,
  getPendingCount,
  clearSyncedProducts,
  getStorageInfo,
  isStorageAvailable,
};
