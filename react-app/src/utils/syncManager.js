/**
 * Sync Manager for auto-uploading pending products
 * Handles background sync with exponential backoff and retry logic
 */

import axios from 'axios';
import {
  getPendingProducts,
  updateProductStatus,
  deletePendingProduct,
  base64ToFile,
} from './offlineStorage';
import API_URL from '../constants';

class SyncManager {
  constructor() {
    this.isSyncing = false;
    this.syncQueue = [];
    this.maxRetries = 3;
    this.retryDelays = [1000, 3000, 5000]; // Exponential backoff in ms
    this.listeners = [];
    this.setupEventListeners();
  }

  /**
   * Setup online/offline event listeners
   */
  setupEventListeners() {
    window.addEventListener('online', () => {
      console.log('[SyncManager] Network restored, starting sync...');
      this.notifyListeners({ type: 'ONLINE' });
      this.syncAll();
    });

    window.addEventListener('offline', () => {
      console.log('[SyncManager] Network lost');
      this.notifyListeners({ type: 'OFFLINE' });
    });

    // Listen for service worker messages
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data.type === 'SYNC_STARTED') {
          this.syncAll();
        }
      });
    }
  }

  /**
   * Add listener for sync events
   */
  addListener(callback) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  /**
   * Notify all listeners
   */
  notifyListeners(event) {
    this.listeners.forEach((callback) => {
      try {
        callback(event);
      } catch (error) {
        console.error('[SyncManager] Listener error:', error);
      }
    });
  }

  /**
   * Check if online
   */
  isOnline() {
    return navigator.onLine;
  }

  /**
   * Sync all pending products
   */
  async syncAll() {
    if (this.isSyncing) {
      console.log('[SyncManager] Sync already in progress');
      return;
    }

    if (!this.isOnline()) {
      console.log('[SyncManager] Device is offline, skipping sync');
      return;
    }

    this.isSyncing = true;
    this.notifyListeners({ type: 'SYNC_START' });

    try {
      const pendingProducts = await getPendingProducts();
      const pendingOnly = pendingProducts.filter(
        (p) => p.syncStatus === 'pending' || p.syncStatus === 'failed'
      );

      console.log(`[SyncManager] Found ${pendingOnly.length} products to sync`);

      if (pendingOnly.length === 0) {
        this.isSyncing = false;
        this.notifyListeners({ type: 'SYNC_COMPLETE', synced: 0, failed: 0 });
        return;
      }

      let synced = 0;
      let failed = 0;

      for (const product of pendingOnly) {
        try {
          await this.syncProduct(product);
          synced++;
          this.notifyListeners({
            type: 'PRODUCT_SYNCED',
            product,
            progress: { synced, total: pendingOnly.length },
          });
        } catch (error) {
          failed++;
          console.error('[SyncManager] Failed to sync product:', error);
          this.notifyListeners({
            type: 'PRODUCT_FAILED',
            product,
            error,
            progress: { failed, total: pendingOnly.length },
          });
        }
      }

      this.notifyListeners({
        type: 'SYNC_COMPLETE',
        synced,
        failed,
        total: pendingOnly.length,
      });
    } catch (error) {
      console.error('[SyncManager] Sync error:', error);
      this.notifyListeners({ type: 'SYNC_ERROR', error });
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Sync single product with retry logic
   */
  async syncProduct(product) {
    const { pendingId, attempts = 0 } = product;

    // Update status to syncing
    await updateProductStatus(pendingId, {
      syncStatus: 'syncing',
      lastAttempt: Date.now(),
    });

    // Check if max retries exceeded
    if (attempts >= this.maxRetries) {
      await updateProductStatus(pendingId, {
        syncStatus: 'failed',
        error: 'Max retry attempts exceeded',
      });
      throw new Error('Max retry attempts exceeded');
    }

    try {
      // Convert Base64 images back to Files
      const pimage = product.pimage
        ? base64ToFile(product.pimage, 'image1.jpg', 'image/jpeg')
        : null;
      const pimage2 = product.pimage2
        ? base64ToFile(product.pimage2, 'image2.jpg', 'image/jpeg')
        : null;

      if (!pimage) {
        throw new Error('Primary image is required');
      }

      // Prepare FormData
      const formData = new FormData();
      formData.append('pname', product.pname);
      formData.append('pdesc', product.pdesc);
      formData.append('price', product.price);
      formData.append('isNegotiable', product.isNegotiable);
      formData.append('category', product.category);
      formData.append('location', product.location);
      formData.append('condition', product.condition);
      formData.append('productAge', product.productAge);
      formData.append('originalUrl', product.originalUrl || '');
      formData.append('videoUrl', product.videoUrl || '');
      formData.append('contactPreference', product.contactPreference);
      formData.append('pimage', pimage);
      if (pimage2) {
        formData.append('pimage2', pimage2);
      }
      formData.append('userId', product.userId);

      // Upload to server
      const response = await axios.post(`${API_URL}/add-product`, formData, {
        timeout: 120000, // 2 minutes
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (response.data.message && response.data.message.includes('success')) {
        // Success - mark as synced
        await updateProductStatus(pendingId, {
          syncStatus: 'synced',
          syncedAt: Date.now(),
          productId: response.data.productId,
        });

        // Delete after 5 seconds (allow UI to show success)
        setTimeout(() => {
          deletePendingProduct(pendingId);
        }, 5000);

        console.log(`[SyncManager] Product synced successfully: ${pendingId}`);
        return response.data;
      } else {
        throw new Error(response.data.message || 'Upload failed');
      }
    } catch (error) {
      // Update attempts count
      await updateProductStatus(pendingId, {
        syncStatus: 'failed',
        error: error.message,
        attempts: attempts + 1,
      });

      // Retry with exponential backoff
      if (attempts < this.maxRetries - 1) {
        const delay = this.retryDelays[attempts] || 5000;
        console.log(`[SyncManager] Retrying in ${delay}ms...`);
        await this.delay(delay);
        return this.syncProduct({ ...product, attempts: attempts + 1 });
      }

      throw error;
    }
  }

  /**
   * Manually trigger sync for specific product
   */
  async syncOne(pendingId) {
    if (!this.isOnline()) {
      throw new Error('Device is offline');
    }

    const products = await getPendingProducts();
    const product = products.find((p) => p.pendingId === pendingId);

    if (!product) {
      throw new Error('Product not found');
    }

    this.notifyListeners({ type: 'SYNC_START' });

    try {
      await this.syncProduct(product);
      this.notifyListeners({
        type: 'SYNC_COMPLETE',
        synced: 1,
        failed: 0,
      });
    } catch (error) {
      this.notifyListeners({
        type: 'SYNC_ERROR',
        error,
      });
      throw error;
    }
  }

  /**
   * Register background sync (if supported)
   */
  async registerBackgroundSync() {
    if ('serviceWorker' in navigator && 'sync' in navigator.serviceWorker) {
      try {
        const registration = await navigator.serviceWorker.ready;
        await registration.sync.register('sync-products');
        console.log('[SyncManager] Background sync registered');
      } catch (error) {
        console.error('[SyncManager] Background sync registration failed:', error);
      }
    }
  }

  /**
   * Helper delay function
   */
  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Get sync status
   */
  getStatus() {
    return {
      isSyncing: this.isSyncing,
      isOnline: this.isOnline(),
    };
  }
}

// Singleton instance
const syncManager = new SyncManager();

export default syncManager;
