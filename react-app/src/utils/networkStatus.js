/**
 * Network Status Utility
 * Detects online/offline status and connection quality
 */

class NetworkStatus {
  constructor() {
    this.listeners = [];
    this.isOnline = navigator.onLine;
    this.connectionType = this.getConnectionType();
    this.effectiveType = this.getEffectiveType();
    this.setupListeners();
  }

  /**
   * Setup event listeners for network changes
   */
  setupListeners() {
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.notifyListeners({
        isOnline: true,
        timestamp: Date.now(),
        connectionType: this.getConnectionType(),
        effectiveType: this.getEffectiveType(),
      });
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.notifyListeners({
        isOnline: false,
        timestamp: Date.now(),
        connectionType: 'none',
        effectiveType: 'none',
      });
    });

    // Listen for connection changes
    if ('connection' in navigator) {
      navigator.connection.addEventListener('change', () => {
        this.connectionType = this.getConnectionType();
        this.effectiveType = this.getEffectiveType();
        this.notifyListeners({
          isOnline: this.isOnline,
          timestamp: Date.now(),
          connectionType: this.connectionType,
          effectiveType: this.effectiveType,
        });
      });
    }
  }

  /**
   * Get connection type (wifi, cellular, etc.)
   */
  getConnectionType() {
    if ('connection' in navigator) {
      return navigator.connection.type || 'unknown';
    }
    return 'unknown';
  }

  /**
   * Get effective connection type (4g, 3g, 2g, slow-2g)
   */
  getEffectiveType() {
    if ('connection' in navigator) {
      return navigator.connection.effectiveType || 'unknown';
    }
    return 'unknown';
  }

  /**
   * Check if connection is slow
   */
  isSlowConnection() {
    const slowTypes = ['slow-2g', '2g'];
    return slowTypes.includes(this.effectiveType);
  }

  /**
   * Add listener for network status changes
   */
  addListener(callback) {
    this.listeners.push(callback);
    // Immediately call with current status
    callback({
      isOnline: this.isOnline,
      connectionType: this.connectionType,
      effectiveType: this.effectiveType,
      timestamp: Date.now(),
    });
    // Return unsubscribe function
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  /**
   * Notify all listeners
   */
  notifyListeners(status) {
    this.listeners.forEach((callback) => {
      try {
        callback(status);
      } catch (error) {
        console.error('[NetworkStatus] Listener error:', error);
      }
    });
  }

  /**
   * Get current status
   */
  getStatus() {
    return {
      isOnline: this.isOnline,
      connectionType: this.connectionType,
      effectiveType: this.effectiveType,
      isSlowConnection: this.isSlowConnection(),
    };
  }

  /**
   * Test actual connectivity by pinging a server
   */
  async testConnectivity(url = 'https://www.google.com/favicon.ico') {
    if (!this.isOnline) {
      return false;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(url, {
        method: 'HEAD',
        mode: 'no-cors',
        cache: 'no-cache',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      return true;
    } catch (error) {
      return false;
    }
  }
}

// Singleton instance
const networkStatus = new NetworkStatus();

export default networkStatus;
