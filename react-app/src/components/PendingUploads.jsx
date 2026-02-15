/**
 * Pending Uploads Component
 * Shows list of products waiting to be uploaded
 */

import React, { useState, useEffect } from 'react';
import { getPendingProducts, deletePendingProduct } from '../utils/offlineStorage';
import syncManager from '../utils/syncManager';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import './PendingUploads.css';

const PendingUploads = () => {
  const [pendingProducts, setPendingProducts] = useState([]);
  const [syncingIds, setSyncingIds] = useState(new Set());
  const { isOnline } = useNetworkStatus();

  useEffect(() => {
    loadPendingProducts();

    // Listen for sync events
    const unsubscribe = syncManager.addListener((event) => {
      if (event.type === 'PRODUCT_SYNCED') {
        // Remove from syncing set
        setSyncingIds((prev) => {
          const next = new Set(prev);
          next.delete(event.product.pendingId);
          return next;
        });
        loadPendingProducts();
      } else if (event.type === 'PRODUCT_FAILED') {
        setSyncingIds((prev) => {
          const next = new Set(prev);
          next.delete(event.product.pendingId);
          return next;
        });
        loadPendingProducts();
      } else if (event.type === 'SYNC_COMPLETE') {
        loadPendingProducts();
      }
    });

    return unsubscribe;
  }, []);

  const loadPendingProducts = async () => {
    try {
      const products = await getPendingProducts();
      const pending = products.filter((p) => p.syncStatus !== 'synced');
      setPendingProducts(pending);
    } catch (error) {
      console.error('Failed to load pending products:', error);
    }
  };

  const handleRetry = async (pendingId) => {
    if (!isOnline) {
      alert('Cannot retry while offline');
      return;
    }

    setSyncingIds((prev) => new Set(prev).add(pendingId));
    try {
      await syncManager.syncOne(pendingId);
    } catch (error) {
      console.error('Retry failed:', error);
      alert(`Failed to upload: ${error.message}`);
    }
  };

  const handleDelete = async (pendingId) => {
    if (!window.confirm('Are you sure you want to delete this pending upload?')) {
      return;
    }

    try {
      await deletePendingProduct(pendingId);
      loadPendingProducts();
    } catch (error) {
      console.error('Failed to delete:', error);
      alert('Failed to delete pending upload');
    }
  };

  const getStatusBadge = (status) => {
    const badges = {
      pending: { text: 'Pending', className: 'status-pending' },
      syncing: { text: 'Uploading...', className: 'status-syncing' },
      failed: { text: 'Failed', className: 'status-failed' },
      synced: { text: 'Uploaded', className: 'status-synced' },
    };
    return badges[status] || badges.pending;
  };

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return `${Math.floor(diffMins / 1440)}d ago`;
  };

  if (pendingProducts.length === 0) {
    return null;
  }

  return (
    <div className="pending-uploads-container">
      <div className="pending-uploads-header">
        <h3>Pending Uploads ({pendingProducts.length})</h3>
        {isOnline && (
          <button
            className="sync-all-btn"
            onClick={() => syncManager.syncAll()}
            disabled={syncManager.isSyncing}
          >
            {syncManager.isSyncing ? 'Syncing...' : 'Sync All'}
          </button>
        )}
      </div>

      <div className="pending-uploads-list">
        {pendingProducts.map((product) => {
          const badge = getStatusBadge(product.syncStatus);
          const isSyncing = syncingIds.has(product.pendingId);

          return (
            <div key={product.pendingId} className="pending-upload-item">
              <div className="pending-upload-image">
                {product.pimage && (
                  <img
                    src={product.pimage}
                    alt={product.pname}
                    loading="lazy"
                  />
                )}
              </div>

              <div className="pending-upload-info">
                <h4 className="pending-upload-name">{product.pname}</h4>
                <p className="pending-upload-price">₹{product.price}</p>
                <div className="pending-upload-meta">
                  <span className="pending-upload-category">{product.category}</span>
                  <span className="pending-upload-time">
                    {formatTimestamp(product.timestamp)}
                  </span>
                </div>

                <div className="pending-upload-status">
                  <span className={`status-badge ${badge.className}`}>
                    {isSyncing ? 'Uploading...' : badge.text}
                  </span>
                  {product.attempts > 0 && (
                    <span className="retry-count">
                      Attempt {product.attempts + 1}/3
                    </span>
                  )}
                </div>

                {product.error && (
                  <p className="pending-upload-error">
                    Error: {product.error}
                  </p>
                )}
              </div>

              <div className="pending-upload-actions">
                {product.syncStatus === 'failed' && isOnline && (
                  <button
                    className="retry-btn"
                    onClick={() => handleRetry(product.pendingId)}
                    disabled={isSyncing}
                  >
                    {isSyncing ? '⏳' : '🔄'}
                  </button>
                )}
                <button
                  className="delete-btn"
                  onClick={() => handleDelete(product.pendingId)}
                  disabled={isSyncing}
                >
                  🗑️
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PendingUploads;
