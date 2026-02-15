/**
 * Offline Banner Component
 * Shows when device is offline
 */

import React from 'react';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import './OfflineBanner.css';

const OfflineBanner = () => {
  const { isOnline, isSlowConnection } = useNetworkStatus();

  if (isOnline && !isSlowConnection) {
    return null;
  }

  return (
    <div className={`offline-banner ${!isOnline ? 'offline' : 'slow'}`}>
      <div className="offline-banner-content">
        {!isOnline ? (
          <>
            <span className="offline-icon">📡</span>
            <span className="offline-text">
              You're offline. Products will be saved locally and uploaded when connection is restored.
            </span>
          </>
        ) : (
          <>
            <span className="offline-icon">🐌</span>
            <span className="offline-text">
              Slow connection detected. Uploads may take longer than usual.
            </span>
          </>
        )}
      </div>
    </div>
  );
};

export default OfflineBanner;
