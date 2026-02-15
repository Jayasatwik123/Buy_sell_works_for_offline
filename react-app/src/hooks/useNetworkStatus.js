/**
 * Custom React Hook for Network Status
 */

import { useState, useEffect } from 'react';
import networkStatus from '../utils/networkStatus';

export const useNetworkStatus = () => {
  const [status, setStatus] = useState(networkStatus.getStatus());

  useEffect(() => {
    // Subscribe to network status changes
    const unsubscribe = networkStatus.addListener((newStatus) => {
      setStatus({
        isOnline: newStatus.isOnline,
        connectionType: newStatus.connectionType,
        effectiveType: newStatus.effectiveType,
        isSlowConnection: networkStatus.isSlowConnection(),
        timestamp: newStatus.timestamp,
      });
    });

    // Cleanup on unmount
    return unsubscribe;
  }, []);

  return status;
};

export default useNetworkStatus;
