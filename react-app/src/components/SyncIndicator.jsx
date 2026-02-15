/**
 * Sync Indicator Component
 * Shows sync progress and status
 */

import React, { useState, useEffect } from 'react';
import syncManager from '../utils/syncManager';
import './SyncIndicator.css';

const SyncIndicator = () => {
  const [syncState, setSyncState] = useState({
    isVisible: false,
    isSyncing: false,
    progress: { synced: 0, total: 0 },
    message: '',
  });

  useEffect(() => {
    const unsubscribe = syncManager.addListener((event) => {
      switch (event.type) {
        case 'SYNC_START':
          setSyncState({
            isVisible: true,
            isSyncing: true,
            progress: { synced: 0, total: 0 },
            message: 'Starting sync...',
          });
          break;

        case 'PRODUCT_SYNCED':
          setSyncState((prev) => ({
            ...prev,
            progress: event.progress,
            message: `Uploading ${event.progress.synced}/${event.progress.total}...`,
          }));
          break;

        case 'PRODUCT_FAILED':
          setSyncState((prev) => ({
            ...prev,
            progress: event.progress,
            message: `Failed to upload some products`,
          }));
          break;

        case 'SYNC_COMPLETE':
          setSyncState({
            isVisible: true,
            isSyncing: false,
            progress: { synced: event.synced, total: event.total },
            message:
              event.synced > 0
                ? `✓ Uploaded ${event.synced}${event.failed > 0 ? `, ${event.failed} failed` : ''}`
                : 'All products synced',
          });
          // Hide after 5 seconds
          setTimeout(() => {
            setSyncState((prev) => ({ ...prev, isVisible: false }));
          }, 5000);
          break;

        case 'SYNC_ERROR':
          setSyncState({
            isVisible: true,
            isSyncing: false,
            progress: { synced: 0, total: 0 },
            message: '✗ Sync failed',
          });
          setTimeout(() => {
            setSyncState((prev) => ({ ...prev, isVisible: false }));
          }, 5000);
          break;

        default:
          break;
      }
    });

    return unsubscribe;
  }, []);

  if (!syncState.isVisible) {
    return null;
  }

  const { isSyncing, progress, message } = syncState;
  const percentage =
    progress.total > 0 ? (progress.synced / progress.total) * 100 : 0;

  return (
    <div className={`sync-indicator ${isSyncing ? 'syncing' : 'complete'}`}>
      <div className="sync-indicator-content">
        <div className="sync-icon">
          {isSyncing ? (
            <div className="spinner"></div>
          ) : message.includes('✓') ? (
            <span className="success-icon">✓</span>
          ) : (
            <span className="error-icon">✗</span>
          )}
        </div>
        <div className="sync-info">
          <div className="sync-message">{message}</div>
          {isSyncing && progress.total > 0 && (
            <div className="sync-progress-bar">
              <div
                className="sync-progress-fill"
                style={{ width: `${percentage}%` }}
              ></div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SyncIndicator;
